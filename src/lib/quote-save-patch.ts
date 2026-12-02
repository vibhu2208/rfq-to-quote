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

/** Merge a partial PATCH body into a persisted-payload baseline (at send time). */
export function mergeQuotePatchBaseline(
  baseline: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...baseline };
  for (const key of Object.keys(patch)) {
    if ((QUOTE_PATCH_KEYS as readonly string[]).includes(key)) {
      merged[key] = patch[key];
    }
  }
  return merged;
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

/** Per-field base values (last server-acknowledged) sent with PATCH for conflict checks. */
export function buildQuoteFieldBases(
  acknowledged: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const bases: Record<string, unknown> = {};
  for (const key of Object.keys(patch)) {
    if ((QUOTE_PATCH_KEYS as readonly string[]).includes(key)) {
      bases[key] = acknowledged[key];
    }
  }
  return bases;
}

/**
 * After a successful PATCH, advance ack only for fields the user has not changed
 * since this request was sent (current still equals sent value).
 */
export function mergeQuotePatchAcknowledgement(
  acknowledged: Record<string, unknown>,
  sent: Record<string, unknown>,
  current: Record<string, unknown>
): Record<string, unknown> {
  let next = { ...acknowledged };
  for (const key of Object.keys(sent)) {
    if (stableJson(current[key]) === stableJson(sent[key])) {
      next = mergeQuotePatchBaseline(next, { [key]: sent[key] });
    }
  }
  return next;
}

export function detectQuoteFieldConflicts(
  existing: Record<string, unknown>,
  patch: Record<string, unknown>,
  fieldBases: Record<string, unknown> | undefined
): string[] {
  if (!fieldBases || Object.keys(fieldBases).length === 0) return [];
  const conflicts: string[] = [];
  for (const key of Object.keys(patch)) {
    if (!(key in fieldBases)) continue;
    const dbVal = existing[key];
    const baseVal = fieldBases[key];
    const newVal = patch[key];
    const dbS = stableJson(dbVal);
    const baseS = stableJson(baseVal);
    const newS = stableJson(newVal);
    if (dbS === newS) continue;
    if (dbS === baseS) continue;
    conflicts.push(key);
  }
  return conflicts;
}