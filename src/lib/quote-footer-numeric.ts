import {
  parseProductNonNegativeNumber,
  productNonNegativeFieldError,
} from "@/lib/products/product-form-validation";

export type QuoteFooterNumericField = "deliveryCharge" | "otherTaxAmount";

export type QuoteFooterNumericDrafts = Record<QuoteFooterNumericField, string>;

export const QUOTE_FOOTER_NON_NEGATIVE_MESSAGE = "Must be 0 or greater";

export function quoteFooterNumericFieldError(draft: string): string | null {
  return productNonNegativeFieldError(draft, "amount");
}

export function quoteFooterNumericBlocksAutosave(
  drafts: QuoteFooterNumericDrafts
): boolean {
  return (
    quoteFooterNumericFieldError(drafts.deliveryCharge) != null ||
    quoteFooterNumericFieldError(drafts.otherTaxAmount) != null
  );
}

/** String shown in footer charge inputs (no leading-zero padding). */
export function quoteFooterNumericDraftFromNumber(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "";
  return String(n);
}

export function quoteFooterDraftsFromCharges(
  deliveryCharge: number,
  otherTaxAmount: number
): QuoteFooterNumericDrafts {
  return {
    deliveryCharge: quoteFooterNumericDraftFromNumber(deliveryCharge),
    otherTaxAmount: quoteFooterNumericDraftFromNumber(otherTaxAmount),
  };
}

/** Parsed charge for totals; keeps last committed value while the draft is invalid. */
export function quoteFooterNumericParsedValue(
  draft: string,
  committed: number
): number {
  if (quoteFooterNumericFieldError(draft)) return committed;
  return parseProductNonNegativeNumber(draft);
}