import type { Rfq } from "@prisma/client";
import {
  activeCatalogFingerprint,
  getActiveCatalogMatchContext,
  getCatalogProductsForWorkspaceMatch,
  loadActiveCatalogForMatch,
} from "@/lib/active-catalog";
import {
  finalizeCatalogMatchPhase,
  matchRfqCatalogHybrid,
  retrieveCatalogMatchPhase,
  type CatalogRetrievalPhase,
  type HybridCatalogMatchInput,
  type HybridCatalogMatchResult,
} from "@/lib/hybrid-catalog-match";

/** Weighted retrieval + AI rerank — aligned with catalog fingerprint invalidation. */
const TTL_MS = 30 * 60_000;

/** Bump when match scoring / retrieval logic changes so warm caches recompute. */
export const CATALOG_MATCH_LOGIC_VERSION = "8";

type CatalogEntry = {
  rfqUpdatedAt: string;
  catalogFingerprint: string;
  expiresAt: number;
  retrieval?: CatalogRetrievalPhase;
  weighted?: HybridCatalogMatchResult;
  full?: HybridCatalogMatchResult;
};

const catalogByRfq = new Map<string, CatalogEntry>();

type VendorEntry = {
  rfqUpdatedAt: string;
  expiresAt: number;
  result: unknown;
};

const vendorByRfq = new Map<string, VendorEntry>();

function rfqStamp(rfq: Pick<Rfq, "updatedAt">): string {
  return rfq.updatedAt.toISOString();
}

function catalogKey(
  rfqId: string,
  rfqUpdatedAt: string,
  catalogFingerprint: string
): string {
  return `${CATALOG_MATCH_LOGIC_VERSION}\0${rfqId}\0${rfqUpdatedAt}\0${catalogFingerprint}`;
}

/** Weighted skipAi result already computed (e.g. after /matches) — no retrieval work. */
export function peekWorkspaceWeightedCatalogMatch(
  rfqId: string,
  rfq: Pick<Rfq, "updatedAt">
): HybridCatalogMatchResult | null {
  const catalogFingerprint = activeCatalogFingerprint();
  const updatedAt = rfqStamp(rfq);
  const key = catalogKey(rfqId, updatedAt, catalogFingerprint);
  const entry = catalogByRfq.get(key);
  if (!entry || entry.expiresAt < Date.now()) return null;
  if (!entry.weighted) return null;
  return entry.weighted;
}

function getCatalogEntry(
  rfqId: string,
  rfqUpdatedAt: string,
  catalogFingerprint: string
): CatalogEntry {
  const now = Date.now();
  const key = catalogKey(rfqId, rfqUpdatedAt, catalogFingerprint);
  let entry = catalogByRfq.get(key);
  if (!entry || entry.expiresAt < now) {
    entry = {
      rfqUpdatedAt,
      catalogFingerprint,
      expiresAt: now + TTL_MS,
    };
    catalogByRfq.set(key, entry);
    for (const [k, v] of catalogByRfq) {
      if (v.expiresAt < now) catalogByRfq.delete(k);
    }
  }
  return entry;
}

/** Shared weighted + AI catalog match for RFQ workspace endpoints. */
export async function getWorkspaceCatalogMatch(
  rfqId: string,
  rfq: Pick<
    Rfq,
    | "updatedAt"
    | "parsedCategory"
    | "parsedSpecs"
    | "subject"
    | "rawText"
  >,
  options: { skipAi: boolean; onlyLineNumbers?: number[] }
): Promise<HybridCatalogMatchResult> {
  const { products, matchContext: warmContext } =
    await getCatalogProductsForWorkspaceMatch();
  const matchContext = warmContext ?? getActiveCatalogMatchContext() ?? undefined;
  const catalogFingerprint = activeCatalogFingerprint();
  const updatedAt = rfqStamp(rfq);
  const partialOnly = options.onlyLineNumbers?.length
    ? [...options.onlyLineNumbers].sort((a, b) => a - b).join(",")
    : "";
  const entry = getCatalogEntry(
    rfqId,
    updatedAt,
    partialOnly
      ? `${catalogFingerprint}\0partial:${partialOnly}`
      : catalogFingerprint
  );

  const input: HybridCatalogMatchInput = {
    parsedCategory: rfq.parsedCategory,
    parsedSpecs: rfq.parsedSpecs,
    subject: rfq.subject,
    rawText: rfq.rawText,
    onlyLineNumbers: options.onlyLineNumbers,
  };

  if (!entry.retrieval) {
    entry.retrieval = retrieveCatalogMatchPhase(products, input, matchContext);
  }

  function weightedLooksStale(result: HybridCatalogMatchResult | undefined): boolean {
    if (!result) return false;
    return result.itemMatches.some(
      (row) =>
        String(row.requirement?.description || "").trim().length > 0 &&
        (row.matches?.length ?? 0) === 0
    );
  }

  if (options.skipAi) {
    if (entry.weighted && weightedLooksStale(entry.weighted)) {
      delete entry.weighted;
      delete entry.retrieval;
    }
    if (!entry.retrieval) {
      entry.retrieval = retrieveCatalogMatchPhase(products, input, matchContext);
    }
    if (!entry.weighted) {
      entry.weighted = await finalizeCatalogMatchPhase(
        products,
        input,
        entry.retrieval,
        { skipAi: true, prebuiltContext: matchContext }
      );
    }
    return entry.weighted;
  }

  if (!entry.full) {
    entry.full = await finalizeCatalogMatchPhase(products, input, entry.retrieval, {
      skipAi: false,
      prebuiltContext: matchContext,
    });
  }
  return entry.full;
}

/** Vitest: seed weighted cache without running hybrid retrieval. */
export function setWorkspaceWeightedMatchForTest(
  rfqId: string,
  rfqUpdatedAt: Date,
  result: HybridCatalogMatchResult
): void {
  rememberWorkspaceWeightedCatalogMatch(rfqId, { updatedAt: rfqUpdatedAt }, result);
}

/** Remember weighted match in-process (e.g. after DB snapshot /matches fast path). */
export function rememberWorkspaceWeightedCatalogMatch(
  rfqId: string,
  rfq: Pick<Rfq, "updatedAt">,
  result: HybridCatalogMatchResult
): void {
  const catalogFingerprint = activeCatalogFingerprint();
  const updatedAt = rfqStamp(rfq);
  const entry = getCatalogEntry(rfqId, updatedAt, catalogFingerprint);
  entry.weighted = result;
  if (result.requirements.length > 0) {
    entry.retrieval = {
      keywords: result.keywords,
      requirements: result.requirements,
      retrieved: result.itemMatches,
      aiEligible: result.aiEligible,
    };
  }
}

/** Invalidate cached matches after RFQ parse / spec edits. */
export function invalidateWorkspaceMatchCache(rfqId: string): void {
  for (const key of catalogByRfq.keys()) {
    const parts = key.split("\0");
    if (parts[1] === rfqId) catalogByRfq.delete(key);
  }
  vendorByRfq.delete(rfqId);
}

export function getWorkspaceVendorMatch<T>(rfqId: string, rfqUpdatedAt: Date): T | null {
  const entry = vendorByRfq.get(rfqId);
  if (!entry || entry.expiresAt < Date.now()) {
    vendorByRfq.delete(rfqId);
    return null;
  }
  if (entry.rfqUpdatedAt !== rfqUpdatedAt.toISOString()) return null;
  return entry.result as T;
}

export function setWorkspaceVendorMatch<T>(
  rfqId: string,
  rfqUpdatedAt: Date,
  result: T
): void {
  vendorByRfq.set(rfqId, {
    rfqUpdatedAt: rfqUpdatedAt.toISOString(),
    expiresAt: Date.now() + TTL_MS,
    result,
  });
}

/** For convert-quote / marketplace when skipAi weighted is enough. */
export async function getWorkspaceCatalogMatchSkipAi(
  rfqId: string,
  rfq: Pick<
    Rfq,
    | "updatedAt"
    | "parsedCategory"
    | "parsedSpecs"
    | "subject"
    | "rawText"
  >,
  options?: { onlyLineNumbers?: number[] }
): Promise<HybridCatalogMatchResult> {
  return getWorkspaceCatalogMatch(rfqId, rfq, {
    skipAi: true,
    onlyLineNumbers: options?.onlyLineNumbers,
  });
}

/** Bypass cache (tests) — full hybrid in one shot. */
export async function uncachedCatalogMatch(
  rfq: Pick<
    Rfq,
    | "parsedCategory"
    | "parsedSpecs"
    | "subject"
    | "rawText"
  >,
  options?: { skipAi?: boolean }
): Promise<HybridCatalogMatchResult> {
  const products = await loadActiveCatalogForMatch();
  const matchContext = getActiveCatalogMatchContext() ?? undefined;
  const input: HybridCatalogMatchInput = {
    parsedCategory: rfq.parsedCategory,
    parsedSpecs: rfq.parsedSpecs,
    subject: rfq.subject,
    rawText: rfq.rawText,
  };
  return matchRfqCatalogHybrid(products, input, {
    ...options,
    precomputedRetrieval: retrieveCatalogMatchPhase(products, input, matchContext),
    prebuiltContext: matchContext,
  });
}