import { normalizeQuoteUnit } from "@/lib/quote-format";
import { parseStandardGstCategoryCode } from "@/lib/products/product-gst-sync";

/** MRP column — only MRP, never fall back to offer. */
export function productListMrpValue(mrp?: number | null): number | null {
  if (mrp == null || !Number.isFinite(mrp) || mrp <= 0) return null;
  return mrp;
}

/**
 * Catalog MRP for quote editor / price stack — explicit Product.mrp only.
 * Never infer from cost, basePrice, offer, lastPrice, or masterData Cost.
 */
export function productCatalogMrpValue(
  mrp?: unknown,
  opts?: { rejectIfEqualsCost?: number | null }
): number | null {
  const value = productListMrpValue(
    typeof mrp === "number"
      ? mrp
      : mrp == null
        ? null
        : Number.isFinite(Number(mrp))
          ? Number(mrp)
          : null
  );
  if (value == null) return null;
  const cost = opts?.rejectIfEqualsCost;
  if (cost != null && cost > 0 && Math.abs(value - cost) < 0.000_1) return null;
  return value;
}

/** Offer column — only catalog offer / sell price field. */
export function productListOfferValue(offerPrice?: number | null): number | null {
  if (offerPrice == null || !Number.isFinite(offerPrice) || offerPrice <= 0) return null;
  return offerPrice;
}

/** Normalize GST category codes (`GST18`), labels (`GST@18%`), and rates to `18%`. */
export function formatProductGstDisplay(input: {
  gstTaxName?: string | null;
  taxCategory?: string | null;
  taxRate?: number | null;
}): string {
  const numericRate =
    input.taxRate != null && Number.isFinite(input.taxRate)
      ? input.taxRate
      : null;
  const name = input.gstTaxName?.trim() || input.taxCategory?.trim();
  if (name) {
    const rateFromCode = parseStandardGstCategoryCode(name);
    if (
      numericRate != null &&
      rateFromCode != null &&
      rateFromCode !== numericRate
    ) {
      const text = Number.isInteger(numericRate)
        ? String(numericRate)
        : String(numericRate);
      return `${text}%`;
    }
    const atMatch = name.match(/@\s*(\d+(?:\.\d+)?)\s*%?/i);
    if (atMatch) return `${atMatch[1]}%`;
    const pctMatch = name.match(/(\d+(?:\.\d+)?)\s*%/);
    if (pctMatch) return `${pctMatch[1]}%`;
    const gstCode = name.match(/^GST(\d+(?:\.\d+)?)$/i);
    if (gstCode) return `${gstCode[1]}%`;
    const bare = name.match(/^(\d+(?:\.\d+)?)\s*%?$/);
    if (bare) return `${bare[1]}%`;
    return name;
  }
  if (numericRate != null) {
    const text = Number.isInteger(numericRate)
      ? String(numericRate)
      : String(numericRate);
    return `${text}%`;
  }
  return "—";
}

const PRODUCT_TYPE_LABELS: Record<string, string> = {
  GOODS: "Goods",
  SERVICE: "Service",
  SERVICES: "Services",
};

/** Lowercase unit for product list + read-only detail (DB / form values unchanged). */
export function formatProductUnitListDisplay(value?: string | null): string {
  const normalized = normalizeQuoteUnit(value);
  return normalized.toLowerCase();
}

/** Human-readable product type enum for list/detail UI (stored value unchanged). */
export function formatProductTypeDisplay(value?: string | null): string {
  const raw = value?.trim();
  if (!raw) return "";
  const label = PRODUCT_TYPE_LABELS[raw.toUpperCase()];
  return label ?? raw;
}