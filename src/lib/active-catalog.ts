import type { Product } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  buildCatalogMatchContext,
  type CatalogMatchContext,
} from "@/lib/product-match";

/** Fields required by hybrid catalog match — excludes bulky masterData JSON. */
export const CATALOG_MATCH_SELECT = {
  id: true,
  code: true,
  name: true,
  description: true,
  unit: true,
  offerPrice: true,
  lastPrice: true,
  basePrice: true,
  mrp: true,
  taxRate: true,
  brand: true,
  category: true,
  subCategory: true,
  modelNo: true,
  partNo: true,
  popularCode: true,
  commCode: true,
  sourceProductId: true,
  active: true,
} as const;

type CachedCatalog = {
  fingerprint: string;
  products: Product[];
  matchContext: CatalogMatchContext;
};

let cached: CachedCatalog | null = null;
let loadInFlight: Promise<CachedCatalog> | null = null;
let warmPromise: Promise<void> | null = null;
let lastCatalogLoadMs = 0;

/** Milliseconds spent loading the catalog from Postgres on the last refresh (0 when served from cache). */
export function consumeLastCatalogLoadMs(): number {
  const ms = lastCatalogLoadMs;
  lastCatalogLoadMs = 0;
  return ms;
}

/** Last active-catalog fingerprint after {@link loadActiveCatalogForMatch}. */
export function activeCatalogFingerprint(): string {
  return cached?.fingerprint ?? "unknown";
}

/** In-memory active catalog after warm — no Postgres round trip. */
export function peekActiveCatalogProducts(): Product[] | null {
  return cached?.products ?? null;
}

/** Pre-built match index — reuse instead of rebuilding on every /matches request. */
export function getActiveCatalogMatchContext(): CatalogMatchContext | null {
  return cached?.matchContext ?? null;
}

export function invalidateActiveCatalogCache(): void {
  cached = null;
  loadInFlight = null;
}

async function refreshActiveCatalog(fingerprint: string): Promise<CachedCatalog> {
  const loadStart = performance.now();
  const products = await prisma.product.findMany({
    where: { active: true },
    select: CATALOG_MATCH_SELECT,
  });
  lastCatalogLoadMs = performance.now() - loadStart;
  const cast = products as Product[];
  const entry: CachedCatalog = {
    fingerprint,
    products: cast,
    matchContext: buildCatalogMatchContext(cast),
  };
  cached = entry;
  console.info(
    `[catalog-cache] refreshed products=${cast.length} load=${lastCatalogLoadMs.toFixed(0)}ms`
  );
  return entry;
}

/** Reuse the active catalog across RFQ match/quote requests until products change. */
export async function loadActiveCatalogForMatch(): Promise<Product[]> {
  if (cached) {
    return cached.products;
  }

  const agg = await prisma.product.aggregate({
    where: { active: true },
    _max: { updatedAt: true },
    _count: { _all: true },
  });
  const fingerprint = `${agg._count._all}:${agg._max.updatedAt?.toISOString() ?? "none"}`;

  if (loadInFlight) {
    const entry = await loadInFlight;
    if (entry.fingerprint === fingerprint) return entry.products;
  }

  const refresh = refreshActiveCatalog(fingerprint);
  loadInFlight = refresh;
  try {
    const entry = await refresh;
    return entry.products;
  } finally {
    if (loadInFlight === refresh) loadInFlight = null;
  }
}

/** Module-load warm shared by instrumentation and /matches — one in-flight promise. */
export const catalogWarmReady: Promise<void> = (() => {
  if (process.env.NEXT_RUNTIME === "edge") return Promise.resolve();
  return ensureActiveCatalogWarmBody();
})();

function ensureActiveCatalogWarmBody(): Promise<void> {
  if (cached) return Promise.resolve();
  if (warmPromise) return warmPromise;
  warmPromise = loadActiveCatalogForMatch()
    .then(() => undefined)
    .catch((err) => {
      console.warn("[catalog-warm] failed", err);
    })
    .finally(() => {
      warmPromise = null;
    });
  return warmPromise;
}

/** Shared boot warm — first caller awaits the same in-flight load. */
export function ensureActiveCatalogWarm(): Promise<void> {
  return ensureActiveCatalogWarmBody();
}

/**
 * Hybrid /matches convert paths — prefer in-memory warm catalog (no Postgres)
 * before falling back to {@link loadActiveCatalogForMatch}.
 */
export async function getCatalogProductsForWorkspaceMatch(): Promise<{
  products: Product[];
  matchContext: CatalogMatchContext | null;
}> {
  const warm = peekActiveCatalogProducts();
  if (warm) {
    return { products: warm, matchContext: getActiveCatalogMatchContext() };
  }
  await ensureActiveCatalogWarm();
  const afterWarm = peekActiveCatalogProducts();
  if (afterWarm) {
    return { products: afterWarm, matchContext: getActiveCatalogMatchContext() };
  }
  const products = await loadActiveCatalogForMatch();
  return { products, matchContext: getActiveCatalogMatchContext() };
}

/** Non-blocking warm for cold Render instances / after deploy. */
export function warmActiveCatalog(): void {
  void ensureActiveCatalogWarm();
}

function resolveIdsFromCatalog(products: Product[], unique: string[]): {
  found: Product[];
  missing: string[];
} {
  const byId = new Map(products.map((p) => [p.id, p]));
  const found: Product[] = [];
  const missing: string[] = [];
  for (const id of unique) {
    const product = byId.get(id);
    if (product) found.push(product);
    else missing.push(id);
  }
  return { found, missing };
}

/** One query for snapshot /matches — only rows referenced by the stored snapshot. */
export async function loadCatalogProductsForMatchSnapshot(
  snapshot: unknown
): Promise<Product[] | null> {
  const { collectSnapshotCatalogProductIds } =
    await import("@/lib/convert-quote-suggestion-snapshot");
  const unique = collectSnapshotCatalogProductIds(snapshot);
  if (unique.length === 0) return null;

  if (cached) {
    const { found, missing } = resolveIdsFromCatalog(cached.products, unique);
    if (missing.length === 0) {
      lastCatalogLoadMs = 0;
      return found;
    }
  }

  const loadStart = performance.now();
  const products = await prisma.product.findMany({
    where: { id: { in: unique }, active: true },
    select: CATALOG_MATCH_SELECT,
  });
  lastCatalogLoadMs = performance.now() - loadStart;
  return products as Product[];
}

/** Quote create paths — resolve ids from the warm catalog (slim select) before hitting Postgres. */
export async function resolveCatalogProductsForQuote(ids: string[]): Promise<Product[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return [];

  if (cached) {
    const { found, missing } = resolveIdsFromCatalog(cached.products, unique);
    if (missing.length === 0) return found;

    const catalog = await loadActiveCatalogForMatch();
    const retry = resolveIdsFromCatalog(catalog, unique);
    if (retry.missing.length === 0) return retry.found;

    const extra = await prisma.product.findMany({
      where: { id: { in: retry.missing } },
      select: CATALOG_MATCH_SELECT,
    });
    return [...retry.found, ...(extra as Product[])];
  }

  const catalog = await loadActiveCatalogForMatch();
  const { found, missing } = resolveIdsFromCatalog(catalog, unique);
  if (missing.length === 0) return found;

  const extra = await prisma.product.findMany({
    where: { id: { in: missing } },
    select: CATALOG_MATCH_SELECT,
  });
  return [...found, ...(extra as Product[])];
}