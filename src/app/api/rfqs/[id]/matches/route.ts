import { NextRequest, NextResponse } from "next/server";
import type { Product } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { matchRfqCatalogHybrid } from "@/lib/hybrid-catalog-match";
import { loadActiveCatalogMatchProducts } from "@/lib/catalog-active-products";
import { withServerTiming } from "@/lib/server-timing";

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

  const rfqStart = performance.now();
  const rfq = await prisma.rfq.findUnique({ where: { id } });
  const rfqMs = performance.now() - rfqStart;

  if (!rfq) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const catalogStart = performance.now();
  const products = await loadActiveCatalogMatchProducts();
  const catalogMs = performance.now() - catalogStart;

  const input = {
    parsedCategory: rfq.parsedCategory,
    parsedSpecs: rfq.parsedSpecs,
    subject: rfq.subject,
    rawText: rfq.rawText,
  };

  const matchStart = performance.now();
  const { keywords, requirements, itemMatches, matches, reranked, aiEligible } =
    await matchRfqCatalogHybrid(products as Product[], input, { skipAi });
  const matchMs = performance.now() - matchStart;
  const totalMs = performance.now() - t0;

  console.info(
    `[rfq-matches] rfq=${id} skipAi=${skipAi} rfq=${rfqMs.toFixed(0)}ms catalog=${catalogMs.toFixed(0)}ms match=${matchMs.toFixed(0)}ms total=${totalMs.toFixed(0)}ms`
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
    { rfq: rfqMs, catalog: catalogMs, match: matchMs, total: totalMs }
  );
}