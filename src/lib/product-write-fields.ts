import { z } from "zod";

/** Shared create fields for POST /api/products (kept in lib for tests). */
export const productCreateBodySchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional().default(""),
  unit: z.string().optional().default("pcs"),
  basePrice: z.coerce.number().nonnegative(),
  offerPrice: z.coerce.number().nonnegative(),
  mrp: z.coerce.number().nonnegative().optional(),
  taxRate: z.coerce.number().nonnegative().optional().default(18),
  taxCategory: z.string().optional().default("GST18"),
  productType: z.enum(["GOODS", "SERVICE"]).optional().default("GOODS"),
  active: z.boolean().optional().default(true),
  openingQty: z.coerce.number().nonnegative().optional(),
  openingUnitCost: z.coerce.number().nonnegative().optional(),
  brand: z.string().optional().nullable(),
  hsnCode: z.string().optional().nullable(),
  modelNo: z.string().optional().nullable(),
  partNo: z.string().optional().nullable(),
  category: z.string().optional().nullable(),
});

export type ProductCreateBody = z.infer<typeof productCreateBodySchema>;

export const productPatchBodySchema = z.object({
  code: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  unit: z.string().optional(),
  category: z.string().optional(),
  brand: z.string().optional(),
  hsnCode: z.string().optional(),
  mrp: z.coerce.number().nonnegative().optional(),
  basePrice: z.coerce.number().nonnegative().optional(),
  offerPrice: z.coerce.number().nonnegative().optional(),
  lastPrice: z.coerce.number().nonnegative().optional(),
  taxRate: z.coerce.number().nonnegative().optional(),
  taxCategory: z.string().optional(),
  productType: z.enum(["GOODS", "SERVICE"]).optional(),
  active: z.boolean().optional(),
});

export function productMrpForStorage(mrp: number | undefined | null): number | null {
  if (mrp == null || !Number.isFinite(mrp) || mrp <= 0) return null;
  return mrp;
}

export function productWriteMrpAndOffer(parsed: {
  mrp?: number;
  offerPrice?: number;
}): { mrp: number | null; offerPrice: number } {
  return {
    mrp: productMrpForStorage(parsed.mrp),
    offerPrice: parsed.offerPrice ?? 0,
  };
}

/** Prisma `data` for PATCH /api/products/[id] (kept in lib for tests). */
export function productPatchPrismaData(
  parsed: z.infer<typeof productPatchBodySchema>,
  now: Date = new Date()
): Record<string, unknown> {
  const { lastPrice, mrp, ...rest } = parsed;
  return {
    ...rest,
    ...(mrp !== undefined ? { mrp: productMrpForStorage(mrp) } : {}),
    ...(lastPrice != null && lastPrice > 0
      ? { lastPrice, lastPricedAt: now, offerPrice: lastPrice }
      : {}),
  };
}