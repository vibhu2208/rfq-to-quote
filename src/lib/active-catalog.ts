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

type CachedCatalog = {
  fingerprint: string;
  products: Product[];
};

let cached: CachedCatalog | null = null;

/** Last active-catalog fingerprint after {@link loadActiveCatalogForMatch}. */
export function activeCatalogFingerprint(): string {
  return cached?.fingerprint ?? "unknown";
}

/** Reuse the active catalog across RFQ match/quote requests until products change. */
export async function loadActiveCatalogForMatch(): Promise<Product[]> {
  const agg = await prisma.product.aggregate({
    where: { active: true },
    _max: { updatedAt: true },
    _count: { _all: true },
  });
  const fingerprint = `${agg._count._all}:${agg._max.updatedAt?.toISOString() ?? "none"}`;
  if (cached?.fingerprint === fingerprint) {
    return cached.products;
  }
  const products = await prisma.product.findMany({
    where: { active: true },
    select: CATALOG_MATCH_SELECT,
  });
  cached = { fingerprint, products: products as Product[] };
  return cached.products;
}