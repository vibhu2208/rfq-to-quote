import type { Product } from "@prisma/client";
import { getDbTarget } from "@/lib/db-context";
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

type CatalogCacheStore = {
  cached: CachedCatalog | null;
  loadInFlight: Promise<CachedCatalog> | null;
  warmPromise: Promise<void> | null;
  /** Postgres load ms during the most recent catalog refresh (reset after consume). */
  lastCatalogLoadMs: number;
  /** Ms this request waited for catalog (incl. boot warm), not boot-only load attribution. */
  lastRequestCatalogWaitMs: number;
};

const CATALOG_CACHE_KEY = "__quoteflowCatalogCache";

function catalogStore(): CatalogCacheStore {
  const cacheKey = `${CATALOG_CACHE_KEY}:${getDbTarget()}`;
  const g = globalThis as typeof globalThis & {
    [key: string]: CatalogCacheStore | undefined;
  };
  if (!g[cacheKey]) {
    g[cacheKey] = {
      cached: null,
      loadInFlight: null,
      warmPromise: null,
      lastCatalogLoadMs: 0,
      lastRequestCatalogWaitMs: 0,
    };
  }
  return g[cacheKey];
}

/** Milliseconds spent loading the catalog from Postgres on the last refresh (0 when served from cache). */
export function consumeLastCatalogLoadMs(): number {
  const store = catalogStore();
  const ms = store.lastCatalogLoadMs;
  store.lastCatalogLoadMs = 0;
  return ms;
}

/** Ms the current request waited to obtain the in-memory catalog (0 when already warm). */
export function consumeRequestCatalogWaitMs(): number {
  const store = catalogStore();
  const ms = store.lastRequestCatalogWaitMs;
  store.lastRequestCatalogWaitMs = 0;
  return ms;
}

/** Last active-catalog fingerprint after {@link loadActiveCatalogForMatch}. */
export function activeCatalogFingerprint(): string {
  return catalogStore().cached?.fingerprint ?? "unknown";
}

/** In-memory active catalog after warm — no Postgres round trip. */
export function peekActiveCatalogProducts(): Product[] | null {
  return catalogStore().cached?.products ?? null;
}

/** Pre-built match index — reuse instead of rebuilding on every /matches request. */
export function getActiveCatalogMatchContext(): CatalogMatchContext | null {
  return catalogStore().cached?.matchContext ?? null;
}

export function invalidateActiveCatalogCache(): void {
  const store = catalogStore();
  store.cached = null;
  store.loadInFlight = null;
}

async function refreshActiveCatalog(fingerprint: string): Promise<CachedCatalog> {
  const store = catalogStore();
  const loadStart = performance.now();
  const products = await prisma.product.findMany({
    where: { active: true },
    select: CATALOG_MATCH_SELECT,
  });
  store.lastCatalogLoadMs = performance.now() - loadStart;
  const cast = products as Product[];
  const entry: CachedCatalog = {
    fingerprint,
    products: cast,
    matchContext: buildCatalogMatchContext(cast),
  };
  store.cached = entry;
  console.info(
    `[catalog-cache] refreshed products=${cast.length} load=${store.lastCatalogLoadMs.toFixed(0)}ms`
  );
  return entry;
}

/** Reuse the active catalog across RFQ match/quote requests until products change. */
export async function loadActiveCatalogForMatch(): Promise<Product[]> {
  const store = catalogStore();
  if (store.cached) {
    store.lastCatalogLoadMs = 0;
    return store.cached.products;
  }

  const agg = await prisma.product.aggregate({
    where: { active: true },
    _max: { updatedAt: true },
    _count: { _all: true },
  });
  const fingerprint = `${agg._count._all}:${agg._max.updatedAt?.toISOString() ?? "none"}`;

  if (store.loadInFlight) {
    const entry = await store.loadInFlight;
    if (entry.fingerprint === fingerprint) return entry.products;
  }

  const refresh = refreshActiveCatalog(fingerprint);
  store.loadInFlight = refresh;
  try {
    const entry = await refresh;
    return entry.products;
  } finally {
    if (store.loadInFlight === refresh) store.loadInFlight = null;
  }
}

/** Module-load warm shared by instrumentation and /matches — one in-flight promise. */
export const catalogWarmReady: Promise<void> = (() => {
  if (process.env.NEXT_RUNTIME === "edge") return Promise.resolve();
  return ensureActiveCatalogWarmBody();
})();

function ensureActiveCatalogWarmBody(): Promise<void> {
  const store = catalogStore();
  if (store.cached) return Promise.resolve();
  if (store.warmPromise) return store.warmPromise;
  const warmStart = performance.now();
  store.warmPromise = loadActiveCatalogForMatch()
    .then((products) => {
      store.lastCatalogLoadMs = 0;
      console.info(
        `[catalog-warm] complete products=${products.length} ms=${(performance.now() - warmStart).toFixed(0)}`
      );
    })
    .catch((err) => {
      console.warn("[catalog-warm] failed", err);
    })
    .finally(() => {
      store.warmPromise = null;
    });
  return store.warmPromise;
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
  const store = catalogStore();
  const waitStart = performance.now();
  const warm = peekActiveCatalogProducts();
  if (warm) {
    store.lastCatalogLoadMs = 0;
    store.lastRequestCatalogWaitMs = performance.now() - waitStart;
    return { products: warm, matchContext: getActiveCatalogMatchContext() };
  }
  await ensureActiveCatalogWarm();
  const afterWarm = peekActiveCatalogProducts();
  if (afterWarm) {
    store.lastRequestCatalogWaitMs = performance.now() - waitStart;
    return { products: afterWarm, matchContext: getActiveCatalogMatchContext() };
  }
  const products = await loadActiveCatalogForMatch();
  store.lastRequestCatalogWaitMs = performance.now() - waitStart;
  return { products, matchContext: getActiveCatalogMatchContext() };
}

/** Boot-only: exercise match retrieval so tokenizers / inverted index are hot before first convert. */
export async function warmCatalogMatchRetrieval(): Promise<void> {
  const products = peekActiveCatalogProducts();
  const matchContext = getActiveCatalogMatchContext();
  if (!products?.length || !matchContext) return;
  const { retrieveCatalogMatchPhase } = await import("@/lib/hybrid-catalog-match");
  const sample = products.slice(0, Math.min(products.length, 64));
  retrieveCatalogMatchPhase(
    sample,
    {
      parsedSpecs: {
        items: [
          {
            lineNumber: 1,
            description: sample[0]?.name?.slice(0, 80) || "patch cable",
            quantity: 1,
            unit: "nos",
          },
        ],
      },
      subject: "warm",
      rawText: "",
    },
    matchContext
  );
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

  const store = catalogStore();
  if (store.cached) {
    const { found, missing } = resolveIdsFromCatalog(store.cached.products, unique);
    if (missing.length === 0) {
      store.lastCatalogLoadMs = 0;
      return found;
    }
  }

  const loadStart = performance.now();
  const products = await prisma.product.findMany({
    where: { id: { in: unique }, active: true },
    select: CATALOG_MATCH_SELECT,
  });
  store.lastCatalogLoadMs = performance.now() - loadStart;
  return products as Product[];
}

/** Quote create paths — resolve ids from the warm catalog (slim select) before hitting Postgres. */
export async function resolveCatalogProductsForQuote(ids: string[]): Promise<Product[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return [];

  if (catalogStore().cached) {
    const { found, missing } = resolveIdsFromCatalog(catalogStore().cached!.products, unique);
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