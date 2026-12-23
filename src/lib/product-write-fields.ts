import { z } from "zod";
import {
  normalizeProductGstForSave,
  parseStandardGstCategoryCode,
} from "@/lib/products/product-gst-sync";

const GST_RATE_BOUNDS_MESSAGE =
  "GST rate must be a number between 0 and 100 inclusive";

/** Validates catalog GST rate % for POST/PATCH bodies (`taxRate` field). */
export function productTaxRateBoundsError(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return GST_RATE_BOUNDS_MESSAGE;
  if (n < 0 || n > 100) return GST_RATE_BOUNDS_MESSAGE;
  return null;
}

const productTaxRateSchema = z.coerce
  .number()
  .superRefine((val, ctx) => {
    const err = productTaxRateBoundsError(val);
    if (err) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
    }
  });

/** Shared create fields for POST /api/products (kept in lib for tests). */
export const productCreateBodySchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional().default(""),
  unit: z.string().optional().default("pcs"),
  basePrice: z.coerce.number().nonnegative(),
  offerPrice: z.coerce.number().nonnegative(),
  mrp: z.coerce.number().nonnegative().optional(),
  taxRate: productTaxRateSchema.optional().default(18),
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
  basePrice: z
    .union([z.null(), z.coerce.number().nonnegative()])
    .optional(),
  offerPrice: z.coerce.number().nonnegative().optional(),
  lastPrice: z.coerce.number().nonnegative().optional(),
  taxRate: productTaxRateSchema.optional(),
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
  const { lastPrice, mrp, taxRate, taxCategory, basePrice, ...rest } = parsed;
  const gst =
    taxRate !== undefined || taxCategory !== undefined
      ? normalizeProductGstForSave(
          taxRate ??
            parseStandardGstCategoryCode(taxCategory ?? "") ??
            0,
          taxCategory ?? ""
        )
      : null;
  return {
    ...rest,
    ...(mrp !== undefined ? { mrp: productMrpForStorage(mrp) } : {}),
    ...(basePrice !== undefined
      ? { basePrice: basePrice == null ? 0 : basePrice }
      : {}),
    ...(gst
      ? { taxRate: gst.taxRate, taxCategory: gst.taxCategory }
      : {}),
    ...(lastPrice != null && lastPrice > 0
      ? { lastPrice, lastPricedAt: now, offerPrice: lastPrice }
      : {}),
  };
}

export function productCreateGstFields(parsed: {
  taxRate?: number;
  taxCategory?: string;
}): { taxRate: number; taxCategory: string } {
  return normalizeProductGstForSave(parsed.taxRate ?? 18, parsed.taxCategory ?? "GST18");
}