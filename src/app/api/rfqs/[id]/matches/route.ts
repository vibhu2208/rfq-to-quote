import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { matchRfqCatalogHybrid } from "@/lib/hybrid-catalog-match";
import { loadActiveCatalogForMatch } from "@/lib/active-catalog";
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

  const parallelStart = performance.now();
  const [rfq, products] = await Promise.all([
    prisma.rfq.findUnique({ where: { id } }),
    loadActiveCatalogForMatch(),
  ]);
  const rfqMs = performance.now() - parallelStart;
  const catalogMs = rfqMs;

  if (!rfq) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const input = {
    parsedCategory: rfq.parsedCategory,
    parsedSpecs: rfq.parsedSpecs,
    subject: rfq.subject,
    rawText: rfq.rawText,
  };

  const matchStart = performance.now();
  const { keywords, requirements, itemMatches, matches, reranked, aiEligible } =
    await matchRfqCatalogHybrid(products, input, { skipAi });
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