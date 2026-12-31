import { after, NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findLeadForScope, notFoundJson } from "@/lib/access/guards";
import { loadRfqForWorkspaceMatch } from "@/lib/rfq-workspace-load";
import {
  catalogWarmReady,
  consumeLastCatalogLoadMs,
  consumeRequestCatalogWaitMs,
  ensureActiveCatalogWarm,
} from "@/lib/active-catalog";

void catalogWarmReady;
import {
  getWorkspaceCatalogMatch,
  invalidateWorkspaceMatchCache,
  rememberWorkspaceWeightedCatalogMatch,
} from "@/lib/rfq-workspace-match-cache";
import { withServerTiming } from "@/lib/server-timing";
import {
  buildSnapshotLinesFromHybridResult,
  convertSuggestionSnapshotIsCurrent,
  persistRfqConvertSuggestionSnapshotIfNeeded,
} from "@/lib/convert-quote-suggestion-snapshot";
import { tryHybridCatalogMatchFromSuggestionSnapshot } from "@/lib/rfq-matches-from-snapshot";
import type { HybridCatalogMatchResult } from "@/lib/hybrid-catalog-match";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Weighted catalog retrieval (top 20) + optional AI re-rank. */
export async function GET(req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const t0 = performance.now();
  const { id } = await params;
  if (!(await findLeadForScope(id, scope))) return notFoundJson();
  const skipAi = req.nextUrl.searchParams.get("skipAi") === "1";
  const refresh = req.nextUrl.searchParams.get("refresh") === "1";
  if (refresh) invalidateWorkspaceMatchCache(id);

  const rfqStart = performance.now();
  const rfq = await loadRfqForWorkspaceMatch(id);
  const rfqMs = performance.now() - rfqStart;

  if (!rfq) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const snapshotFastPath =
    skipAi && !refresh && convertSuggestionSnapshotIsCurrent(rfq);

  let hybrid: HybridCatalogMatchResult | undefined = undefined;
  let matchMs = 0;
  let snapMs = 0;
  let matchSrc: string | undefined;
  let cached = 0;

  if (snapshotFastPath) {
    const snapStart = performance.now();
    const fromSnapshot = await tryHybridCatalogMatchFromSuggestionSnapshot(rfq);
    snapMs = performance.now() - snapStart;
    if (fromSnapshot) {
      hybrid = fromSnapshot;
      rememberWorkspaceWeightedCatalogMatch(id, rfq, fromSnapshot);
      matchSrc = "snapshot";
      cached = 1;
    }
  }

  if (!hybrid) {
    await ensureActiveCatalogWarm();
    const matchStart = performance.now();
    hybrid = await getWorkspaceCatalogMatch(id, rfq, { skipAi });
    matchMs = performance.now() - matchStart;

    const snapLines = buildSnapshotLinesFromHybridResult(rfq, hybrid);
    after(() => {
      void persistRfqConvertSuggestionSnapshotIfNeeded(id, rfq, snapLines, hybrid).catch(
        (err) => {
          console.error(`[rfq-matches] deferred snapshot failed rfq=${id}`, err);
        }
      );
    });
  }

  const { keywords, requirements, itemMatches, matches, reranked, aiEligible } =
    hybrid;
  const catalogMs = consumeRequestCatalogWaitMs() + consumeLastCatalogLoadMs();
  const totalMs = performance.now() - t0;

  console.info(
    `[rfq-matches] rfq=${id} skipAi=${skipAi} src=${matchSrc ?? "hybrid"} rfq=${rfqMs.toFixed(0)}ms match=${matchMs.toFixed(0)}ms snap=${snapMs.toFixed(0)}ms total=${totalMs.toFixed(0)}ms cached=${cached}`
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
      cached,
      ...(matchSrc ? { src: { dur: 0, desc: matchSrc } } : {}),
    }
  );
}