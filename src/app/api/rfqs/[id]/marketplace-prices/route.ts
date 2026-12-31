import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findLeadForScope, notFoundJson } from "@/lib/access/guards";
import { catalogBindingLooksMismatched } from "@/lib/product-match";
import { buildMarketplaceLineQueries, buildMarketplaceQuery, extractBudget } from "@/lib/marketplace/query";
import { searchMarketplaces } from "@/lib/marketplace/search";
import { loadStoredMarketplacePrices, normalizeMarketplaceComparison, saveMarketplacePrices } from "@/lib/marketplace/store";
import { relevantListings, usableCatalogPrice } from "@/lib/marketplace/relevance";
import type { MarketplaceComparison, MarketplaceLineComparison } from "@/lib/marketplace/types";
import { withServerTiming } from "@/lib/server-timing";
import { getWorkspaceCatalogMatchSkipAi } from "@/lib/rfq-workspace-match-cache";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export const maxDuration = 60;

function emptyComparison(query: string, rfq: {
  parsedSpecs: unknown;
}): MarketplaceComparison {
  return {
    query,
    budget: extractBudget(rfq.parsedSpecs),
    catalogPrice: null,
    catalogProductName: null,
    amazon: [],
    flipkart: [],
    indiamart: [],
    fetchedAt: new Date(0).toISOString(),
    needsFetch: true,
  };
}

/** Load stored marketplace prices, or fetch + persist when refresh=true. */
export async function GET(req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const t0 = performance.now();
  const { id } = await params;
  if (!(await findLeadForScope(id, scope))) return notFoundJson();
  const refresh = req.nextUrl.searchParams.get("refresh") === "true";

  const rfq = await prisma.rfq.findUnique({ where: { id } });
  if (!rfq) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const input = {
    parsedCategory: rfq.parsedCategory,
    parsedSpecs: rfq.parsedSpecs,
    subject: rfq.subject,
    rawText: rfq.rawText,
  };

  const query = buildMarketplaceQuery(input);
  if (!query) {
    return NextResponse.json(
      { error: "RFQ must be parsed with enough product detail to search marketplaces" },
      { status: 400 }
    );
  }

  if (!refresh) {
    const stored = await loadStoredMarketplacePrices(id, query);
    const totalMs = performance.now() - t0;
    const payload = stored ?? emptyComparison(query, rfq);
    return withServerTiming(payload, { total: totalMs, cached: stored ? 1 : 0 });
  }

  const lineQueries = buildMarketplaceLineQueries(input);
  const matchStart = performance.now();
  const hybrid = await getWorkspaceCatalogMatchSkipAi(id, rfq);
  const itemMatches = hybrid.itemMatches.map((item) => ({
    ...item,
    matches: item.matches.slice(0, 4),
  }));
  const matchMs = performance.now() - matchStart;

  const errors: string[] = [];
  const lines: MarketplaceLineComparison[] = await Promise.all(
    lineQueries.map(async (line) => {
      const searched = await searchMarketplaces(line.query, { timeoutMs: 12_000 });
      for (const message of searched.errors) {
        errors.push(`Line ${line.lineNumber}: ${message}`);
      }
      const top = itemMatches
        .find((item) => item.lineNumber === line.lineNumber)
        ?.matches.find((match) => {
          if (usableCatalogPrice(match.product.offerPrice) == null) return false;
          return !catalogBindingLooksMismatched(
            line.label,
            `${match.product.name} ${match.product.description || ""}`
          );
        });
      return {
        lineNumber: line.lineNumber,
        label: line.label,
        query: line.query,
        catalogPrice: usableCatalogPrice(top?.product.offerPrice ?? null),
        catalogProductName: top?.product.name ?? null,
        amazon: relevantListings(searched.amazon, line.query),
        flipkart: relevantListings(searched.flipkart, line.query),
        indiamart: relevantListings(searched.indiamart, line.query),
      };
    })
  );

  const first = lines[0];
  const result: MarketplaceComparison = normalizeMarketplaceComparison(
    {
      query,
      budget: extractBudget(rfq.parsedSpecs),
      catalogPrice: first?.catalogPrice ?? null,
      catalogProductName: first?.catalogProductName ?? null,
      amazon: first?.amazon ?? [],
      flipkart: first?.flipkart ?? [],
      indiamart: first?.indiamart ?? [],
      lines,
      ...(errors.length > 0 ? { errors } : {}),
    },
    new Date().toISOString()
  )!;

  result.cached = false;
  result.needsFetch = false;

  await saveMarketplacePrices(id, query, result);
  const totalMs = performance.now() - t0;
  return withServerTiming(result, {
    match: matchMs,
    total: totalMs,
    cached: matchMs < 5 ? 1 : 0,
  });
}
