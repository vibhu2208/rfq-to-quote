import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import {
  catalogWarmReady,
  consumeLastCatalogLoadMs,
  ensureActiveCatalogWarm,
} from "@/lib/active-catalog";

void catalogWarmReady;
import {
  getWorkspaceCatalogMatch,
  invalidateWorkspaceMatchCache,
} from "@/lib/rfq-workspace-match-cache";
import { withServerTiming } from "@/lib/server-timing";
import {
  buildSnapshotLinesFromHybridResult,
  persistRfqConvertSuggestionSnapshotIfNeeded,
} from "@/lib/convert-quote-suggestion-snapshot";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Weighted catalog retrieval (top 20) + optional AI re-rank. */
export async function GET(req: NextRequest, { params }: Params) {
  const { error } = await requireSession();
  if (error) return error;

  const t0 = performance.now();
  const { id } = await params;
  const skipAi = req.nextUrl.searchParams.get("skipAi") === "1";
  const refresh = req.nextUrl.searchParams.get("refresh") === "1";
  if (refresh) invalidateWorkspaceMatchCache(id);

  await ensureActiveCatalogWarm();

  const rfqStart = performance.now();
  const rfq = await prisma.rfq.findUnique({
    where: { id },
    select: {
      id: true,
      updatedAt: true,
      parsedCategory: true,
      parsedSpecs: true,
      subject: true,
      rawText: true,
      convertSuggestionSnapshot: true,
    },
  });
  const rfqMs = performance.now() - rfqStart;

  if (!rfq) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const matchStart = performance.now();
  const hybrid = await getWorkspaceCatalogMatch(id, rfq, { skipAi });
  const { keywords, requirements, itemMatches, matches, reranked, aiEligible } =
    hybrid;
  const matchMs = performance.now() - matchStart;
  const catalogMs = consumeLastCatalogLoadMs();

  const snapLines = buildSnapshotLinesFromHybridResult(rfq, hybrid);
  const snapWrite = persistRfqConvertSuggestionSnapshotIfNeeded(id, rfq, snapLines);
  const snapMs = await snapWrite;
  const totalMs = performance.now() - t0;

  console.info(
    `[rfq-matches] rfq=${id} skipAi=${skipAi} rfq=${rfqMs.toFixed(0)}ms match=${matchMs.toFixed(0)}ms total=${totalMs.toFixed(0)}ms`
  );

  return withServerTiming(
    {
      keywords,
      parsedCategory: rfq.parsedCategory,
      requirements,
      itemMatches,
      matches,
      reranked,
      aiEligible,
    },
    {
      rfq: rfqMs,
      catalog: catalogMs,
      match: matchMs,
      snap: snapMs,
      total: totalMs,
      cached: catalogMs < 1 && matchMs < 15 ? 1 : 0,
    }
  );
}