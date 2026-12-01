import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { matchRfqCatalogHybrid } from "@/lib/hybrid-catalog-match";
import { loadActiveCatalogForMatch } from "@/lib/active-catalog";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Weighted catalog retrieval (top 20) + optional AI re-rank. */
export async function GET(req: NextRequest, { params }: Params) {
  const { error } = await requireSession();
  if (error) return error;

  const { id } = await params;
  const skipAi = req.nextUrl.searchParams.get("skipAi") === "1";

  const [rfq, products] = await Promise.all([
    prisma.rfq.findUnique({ where: { id } }),
    loadActiveCatalogForMatch(),
  ]);

  if (!rfq) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const input = {
    parsedCategory: rfq.parsedCategory,
    parsedSpecs: rfq.parsedSpecs,
    subject: rfq.subject,
    rawText: rfq.rawText,
  };

  const { keywords, requirements, itemMatches, matches, reranked, aiEligible } =
    await matchRfqCatalogHybrid(products, input, { skipAi });

  return NextResponse.json({
    keywords,
    parsedCategory: rfq.parsedCategory,
    requirements,
    itemMatches,
    matches,
    reranked,
    aiEligible,
  });
}
