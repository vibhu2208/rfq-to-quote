/** Keys eligible for partial quote PATCH (autosave). */
export const QUOTE_PATCH_KEYS = [
  "buyerName",
  "buyerCompany",
  "buyerEmail",
  "buyerPhone",
  "buyerState",
  "buyerAddress",
  "buyerGstin",
  "withGst",
  "showHsn",
  "showUnit",
  "gstMode",
  "deliveryCharge",
  "discountPercent",
  "discountAmount",
  "otherTaxAmount",
  "otherTaxLabel",
  "notes",
  "quoteNumber",
  "quoteName",
  "introText",
  "termsText",
  "closingText",
  "quoteDate",
  "status",
  "manualOverrides",
  "subtotal",
  "gstAmount",
  "grandTotal",
  "lineItems",
] as const;

export type QuotePatchKey = (typeof QUOTE_PATCH_KEYS)[number];

function stableJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

/**
 * Build a partial save body containing only fields that differ from the last persisted payload.
 */
export function diffQuoteSavePayload(
  prev: Record<string, unknown>,
  next: Record<string, unknown>
): Record<string, unknown> | null {
  const patch: Record<string, unknown> = {};
  for (const key of QUOTE_PATCH_KEYS) {
    if (!(key in next) && !(key in prev)) continue;
    if (stableJson(prev[key]) !== stableJson(next[key])) {
      patch[key] = next[key];
    }
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

/**
 * Returns true when an in-flight save response must not overwrite newer local editor state.
 */
export function shouldIgnoreStaleQuoteSave(
  generationAtRequest: number,
  currentGeneration: number
): boolean {
  return currentGeneration !== generationAtRequest;
}