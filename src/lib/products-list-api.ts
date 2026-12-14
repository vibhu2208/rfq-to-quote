/** Lean Prisma select for paginated /products catalog rows (no masterData JSON). */
export const productCatalogListSelect = {
  id: true,
  code: true,
  name: true,
  unit: true,
  sourceProductId: true,
  category: true,
  subCategory: true,
  brand: true,
  hsnCode: true,
  modelNo: true,
  taxCategory: true,
  offerPrice: true,
  lastPrice: true,
  taxRate: true,
  mrp: true,
  active: true,
} as const;