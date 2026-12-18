/** Lean Prisma select for paginated /products catalog rows (no masterData JSON). */
export const productCatalogListSelect = {
  id: true,
  code: true,
  name: true,
  description: true,
  unit: true,
  productType: true,
  sourceProductId: true,
  category: true,
  subCategory: true,
  brand: true,
  hsnCode: true,
  modelNo: true,
  taxCategory: true,
  basePrice: true,
  offerPrice: true,
  lastPrice: true,
  taxRate: true,
  mrp: true,
  active: true,
} as const;

/** Apply a PATCH/POST product payload onto an in-memory catalog page row. */
export function mergeSavedProductIntoList<T extends { id: string }>(
  items: T[],
  saved: T
): T[] {
  const idx = items.findIndex((p) => p.id === saved.id);
  if (idx < 0) return items;
  const next = items.slice();
  next[idx] = { ...next[idx], ...saved };
  return next;
}