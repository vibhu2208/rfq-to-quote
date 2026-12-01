import type { Product } from "@prisma/client";
import { prisma } from "@/lib/prisma";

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

type CatalogMatchProduct = Pick<Product, keyof typeof CATALOG_MATCH_SELECT>;

const CACHE_TTL_MS = 120_000;

type CacheEntry = {
  loadedAt: number;
  products: CatalogMatchProduct[];
};

const globalCache = globalThis as unknown as {
  __quoteFlowCatalogMatchCache?: CacheEntry;
};

export async function loadActiveCatalogMatchProducts(): Promise<
  CatalogMatchProduct[]
> {
  const now = Date.now();
  const cached = globalCache.__quoteFlowCatalogMatchCache;
  if (cached && now - cached.loadedAt < CACHE_TTL_MS) {
    return cached.products;
  }
  const products = await prisma.product.findMany({
    where: { active: true },
    select: CATALOG_MATCH_SELECT,
  });
  globalCache.__quoteFlowCatalogMatchCache = {
    loadedAt: now,
    products,
  };
  return products;
}