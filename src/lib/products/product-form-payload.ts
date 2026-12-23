import {
  parseProductOptionalCost,
  productCostPatchDecision,
} from "@/lib/products/product-cost-form";
import {
  parseProductGstRatePercent,
  parseProductNonNegativeNumber,
} from "@/lib/products/product-form-validation";
import { normalizeProductGstForSave } from "@/lib/products/product-gst-sync";

export type ProductFormPayloadInput = {
  code: string;
  name: string;
  description: string;
  unit: string;
  productType: "GOODS" | "SERVICE";
  category: string;
  brand: string;
  hsnCode: string;
  mrp: string;
  basePrice: string;
  offerPrice: string;
  lastPrice: string;
  taxRate: string;
  taxCategory: string;
  active: boolean;
  openingQty: string;
  openingUnitCost: string;
};

export function buildProductCreatePayload(form: ProductFormPayloadInput): Record<string, unknown> {
  const cost = parseProductOptionalCost(form.basePrice);
  const gst = normalizeProductGstForSave(
    parseProductGstRatePercent(form.taxRate),
    form.taxCategory
  );
  return {
    ...form,
    mrp: parseProductNonNegativeNumber(form.mrp),
    basePrice: cost ?? 0,
    offerPrice: parseProductNonNegativeNumber(form.offerPrice),
    lastPrice: parseProductNonNegativeNumber(form.lastPrice),
    openingQty: parseProductNonNegativeNumber(form.openingQty),
    openingUnitCost: parseProductNonNegativeNumber(form.openingUnitCost),
    taxRate: gst.taxRate,
    taxCategory: gst.taxCategory,
  };
}

export function buildProductPatchPayload(
  form: ProductFormPayloadInput,
  originalCost: number | null | undefined
): Record<string, unknown> {
  const gst = normalizeProductGstForSave(
    parseProductGstRatePercent(form.taxRate),
    form.taxCategory
  );
  const payload: Record<string, unknown> = {
    name: form.name,
    description: form.description,
    unit: form.unit,
    productType: form.productType,
    category: form.category,
    brand: form.brand,
    hsnCode: form.hsnCode,
    mrp: parseProductNonNegativeNumber(form.mrp),
    offerPrice: parseProductNonNegativeNumber(form.offerPrice),
    lastPrice: parseProductNonNegativeNumber(form.lastPrice),
    taxRate: gst.taxRate,
    taxCategory: gst.taxCategory,
    active: form.active,
  };

  const costDecision = productCostPatchDecision(form.basePrice, originalCost);
  if (costDecision.action === "set") {
    payload.basePrice = costDecision.value ?? 0;
  }

  return payload;
}