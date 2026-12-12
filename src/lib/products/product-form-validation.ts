export const INDIAN_GST_SLABS = [0, 0.25, 3, 5, 12, 18, 28] as const;

export type ProductFormLike = {
  hsnCode: string;
  taxRate: number;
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

export function productGstRateFieldError(value: number): string | null {
  if (!Number.isFinite(value)) return "Enter a valid GST rate";
  const match = INDIAN_GST_SLABS.some((slab) => slab === value);
  if (!match) {
    return "GST rate must be 0, 0.25, 3, 5, 12, 18, or 28";
  }
  return null;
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