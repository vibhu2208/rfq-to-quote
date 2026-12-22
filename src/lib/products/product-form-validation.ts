export const INDIAN_GST_SLABS = [0, 0.25, 3, 5, 12, 18, 28] as const;

export type ProductFormLike = {
  hsnCode: string;
  /** Raw GST % input (kept as string so partial values like "-" or "1e" are not coerced). */
  taxRate: string;
  mrp: string;
  basePrice: string;
  offerPrice: string;
  lastPrice: string;
  openingQty: string;
  openingUnitCost: string;
};

export type ProductFormFieldErrors = Partial<
  Record<
    | "hsnCode"
    | "taxRate"
    | "mrp"
    | "basePrice"
    | "offerPrice"
    | "lastPrice"
    | "openingQty"
    | "openingUnitCost",
    string
  >
>;

export function productHsnFieldError(value: string): string | null {
  const code = String(value ?? "").trim();
  if (!code) return null;
  if (!/^\d+$/.test(code)) return "Code must be digits only";
  if (![4, 6, 8].includes(code.length)) {
    return "Code must be 4, 6, or 8 digits";
  }
  return null;
}

const GST_SLAB_ERROR =
  "GST rate must be 0, 0.25, 3, 5, 12, 18, or 28";

export function productGstRateFieldError(value: string | number): string | null {
  const raw =
    typeof value === "number"
      ? String(value)
      : String(value ?? "").trim();
  if (!raw) return "Enter a valid GST rate";
  if (/e/i.test(raw)) return GST_SLAB_ERROR;
  if (raw === "-" || raw === "+" || /^-/.test(raw)) return GST_SLAB_ERROR;
  if (!/^\d+(\.\d+)?$/.test(raw)) return GST_SLAB_ERROR;
  const n = Number(raw);
  if (!Number.isFinite(n)) return "Enter a valid GST rate";
  const match = INDIAN_GST_SLABS.some((slab) => slab === n);
  if (!match) return GST_SLAB_ERROR;
  return null;
}

/** Parse a validated GST slab string for API payloads (invalid → 0). */
export function parseProductGstRatePercent(value: string): number {
  const err = productGstRateFieldError(value);
  if (err) return 0;
  return Number(String(value).trim());
}

export function productNonNegativeFieldError(
  value: string,
  label: string
): string | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (raw === "-" || raw === "+") return "Must be 0 or greater";
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    if (/^-/.test(raw)) return "Must be 0 or greater";
    return `Enter a valid ${label}`;
  }
  if (n < 0) return "Must be 0 or greater";
  return null;
}

/** Parse a non-negative price/qty string for API payloads (invalid → 0). */
export function parseProductNonNegativeNumber(value: string): number {
  const raw = String(value ?? "").trim();
  if (!raw) return 0;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export type ProductFormValidationOptions = {
  /** Validate opening qty / unit cost (Add product · Goods only). */
  includeOpening?: boolean;
};

export function productFormFieldErrors(
  form: ProductFormLike,
  options: ProductFormValidationOptions = {}
): ProductFormFieldErrors {
  const errors: ProductFormFieldErrors = {};
  const hsn = productHsnFieldError(form.hsnCode);
  if (hsn) errors.hsnCode = hsn;
  const rate = productGstRateFieldError(form.taxRate);
  if (rate) errors.taxRate = rate;

  const mrp = productNonNegativeFieldError(form.mrp, "MRP");
  if (mrp) errors.mrp = mrp;
  const cost = productNonNegativeFieldError(form.basePrice, "Cost");
  if (cost) errors.basePrice = cost;
  const offer = productNonNegativeFieldError(form.offerPrice, "Offer price");
  if (offer) errors.offerPrice = offer;
  const last = productNonNegativeFieldError(form.lastPrice, "Last price");
  if (last) errors.lastPrice = last;

  if (options.includeOpening) {
    const qty = productNonNegativeFieldError(form.openingQty, "Opening qty");
    if (qty) errors.openingQty = qty;
    const unit = productNonNegativeFieldError(
      form.openingUnitCost,
      "Opening unit cost"
    );
    if (unit) errors.openingUnitCost = unit;
  }

  return errors;
}

export function productFormIsValid(
  form: ProductFormLike,
  options: ProductFormValidationOptions = {}
): boolean {
  return Object.keys(productFormFieldErrors(form, options)).length === 0;
}