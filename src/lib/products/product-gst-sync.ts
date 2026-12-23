import { productGstRateFieldError } from "@/lib/products/product-form-validation";

/** Standard catalog GST code suffix, e.g. 18 → `GST18`, 0.25 → `GST0.25`. */
export function formatStandardGstCategoryCode(rate: number): string {
  const text = Number.isInteger(rate) ? String(rate) : String(rate);
  return `GST${text}`;
}

/** Parse `GST18` / `gst5` style codes; returns null for non-standard labels. */
export function parseStandardGstCategoryCode(code: string): number | null {
  const match = String(code ?? "")
    .trim()
    .match(/^GST(\d+(?:\.\d+)?)$/i);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) ? n : null;
}

export function isValidIndianGstSlabRate(rate: number): boolean {
  return productGstRateFieldError(rate) === null;
}

export function syncProductGstFromRatePercent(taxRate: number): {
  taxRate: number;
  taxCategory: string;
} {
  return {
    taxRate,
    taxCategory: formatStandardGstCategoryCode(taxRate),
  };
}

export function syncProductGstFromCategoryChange(
  taxCategory: string,
  currentTaxRate: number
): { taxRate: number; taxCategory: string } {
  const fromCode = parseStandardGstCategoryCode(taxCategory);
  if (fromCode != null && isValidIndianGstSlabRate(fromCode)) {
    return syncProductGstFromRatePercent(fromCode);
  }
  return {
    taxCategory: String(taxCategory ?? "").trim(),
    taxRate: currentTaxRate,
  };
}

/** Ensure stored GST code and numeric rate agree (rate wins on conflicts). */
export function normalizeProductGstForSave(
  taxRate: number,
  taxCategory: string
): { taxRate: number; taxCategory: string } {
  if (isValidIndianGstSlabRate(taxRate)) {
    return syncProductGstFromRatePercent(taxRate);
  }
  const fromCode = parseStandardGstCategoryCode(taxCategory);
  if (fromCode != null && isValidIndianGstSlabRate(fromCode)) {
    return syncProductGstFromRatePercent(fromCode);
  }
  return { taxRate, taxCategory };
}