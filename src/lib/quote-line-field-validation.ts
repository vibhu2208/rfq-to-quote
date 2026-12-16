import { MAX_QUOTE_LINE_QTY } from "@/lib/quote-amount-limits";

export const QUOTE_LINE_ZERO_PRICE_WARNING =
  "Price is ₹0, so this line adds nothing to the total";

export type FieldCommitResult =
  | { ok: true; value: number }
  | { ok: false; message: string };

/** Resolve a quantity field on blur — invalid values are not committed. */
export function resolveQuoteLineQtyInput(
  raw: string,
  prior: number
): FieldCommitResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, message: "Quantity is required" };
  }
  if (/[a-z]/i.test(trimmed)) {
    return { ok: false, message: "Quantity must be a number" };
  }
  const next = Number(trimmed);
  if (!Number.isFinite(next)) {
    return { ok: false, message: "Quantity must be a number" };
  }
  if (next < 0) {
    return { ok: false, message: "Quantity cannot be negative" };
  }
  if (next === 0) {
    return { ok: false, message: "Quantity must be greater than 0" };
  }
  if (next > MAX_QUOTE_LINE_QTY) {
    return {
      ok: false,
      message: `Quantity must be at most ${MAX_QUOTE_LINE_QTY.toLocaleString("en-IN")}`,
    };
  }
  if (next !== prior) return { ok: true, value: next };
  return { ok: true, value: prior };
}

/** Draft while typing — allow an optional leading minus and one decimal point. */
/** Resolve a per-line discount % on blur — invalid values are not committed. */
export function resolveQuoteLineDiscountInput(
  raw: string,
  prior: number
): FieldCommitResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: 0 };
  }
  if (/[a-z]/i.test(trimmed)) {
    return { ok: false, message: "Discount must be a number" };
  }
  const next = Number(trimmed);
  if (!Number.isFinite(next)) {
    return { ok: false, message: "Discount must be a number" };
  }
  if (next < 0) {
    return { ok: false, message: "Discount cannot be negative" };
  }
  if (next > 100) {
    return { ok: false, message: "Discount cannot exceed 100%" };
  }
  if (next === prior) return { ok: true, value: prior };
  return { ok: true, value: next };
}

/** Inline validation while typing (does not require blur). */
export function quoteLineDiscountDraftError(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/[a-z]/i.test(trimmed)) return "Discount must be a number";
  const next = Number(trimmed);
  if (!Number.isFinite(next)) return "Discount must be a number";
  if (next < 0) return "Discount cannot be negative";
  if (next > 100) return "Discount cannot exceed 100%";
  return null;
}

/** Draft while typing — optional leading minus, digits, and at most one decimal point. */
export function sanitizeQuoteLineDiscountDraft(raw: string): string | null {
  return sanitizeQuoteLinePercentDraft(raw);
}

/** Resolve per-line tax % on blur — invalid values are not committed. */
export function resolveQuoteLineTaxInput(
  raw: string,
  prior: number
): FieldCommitResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: 0 };
  }
  if (/[a-z]/i.test(trimmed)) {
    return { ok: false, message: "Tax must be a number" };
  }
  const next = Number(trimmed);
  if (!Number.isFinite(next)) {
    return { ok: false, message: "Tax must be a number" };
  }
  if (next < 0) {
    return { ok: false, message: "Tax cannot be negative" };
  }
  if (next > 100) {
    return { ok: false, message: "Tax cannot exceed 100%" };
  }
  if (next === prior) return { ok: true, value: prior };
  return { ok: true, value: next };
}

/** Inline validation while typing (does not require blur). */
export function quoteLineTaxDraftError(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/[a-z]/i.test(trimmed)) return "Tax must be a number";
  const next = Number(trimmed);
  if (!Number.isFinite(next)) return "Tax must be a number";
  if (next < 0) return "Tax cannot be negative";
  if (next > 100) return "Tax cannot exceed 100%";
  return null;
}

export function sanitizeQuoteLineTaxDraft(raw: string): string | null {
  return sanitizeQuoteLinePercentDraft(raw);
}

export function sanitizeQuoteLinePercentDraft(raw: string): string | null {
  if (/[^\d.\-]/.test(raw)) return null;
  const cleaned = raw;
  const minusCount = (cleaned.match(/-/g) || []).length;
  if (minusCount > 1) return null;
  if (minusCount === 1 && !cleaned.startsWith("-")) return null;
  const body = cleaned.startsWith("-") ? cleaned.slice(1) : cleaned;
  const dots = (body.match(/\./g) || []).length;
  if (dots > 1) return null;
  return cleaned;
}

export function sanitizeQuoteLineQtyDraft(raw: string): string | null {
  if (/[^\d.\-]/.test(raw)) return null;
  const cleaned = raw;
  const minusCount = (cleaned.match(/-/g) || []).length;
  if (minusCount > 1) return null;
  if (minusCount === 1 && !cleaned.startsWith("-")) return null;
  const body = cleaned.startsWith("-") ? cleaned.slice(1) : cleaned;
  const dots = (body.match(/\./g) || []).length;
  if (dots > 1) return null;
  return cleaned;
}