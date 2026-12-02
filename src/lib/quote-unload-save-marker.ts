export const QUOTE_UNLOAD_SAVE_MARKER_KEY = "quoteflow:quote-unload-save";

export type QuoteUnloadSaveMarker = {
  quoteId: string;
  payloadJson: string;
  ts: number;
};

export const QUOTE_UNLOAD_SAVE_MAX_AGE_MS = 10_000;

export function writeQuoteUnloadSaveMarker(marker: QuoteUnloadSaveMarker): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(QUOTE_UNLOAD_SAVE_MARKER_KEY, JSON.stringify(marker));
  } catch {
    // sessionStorage may be unavailable in private mode or quota exceeded
  }
}

export function readQuoteUnloadSaveMarker(
  quoteId: string,
  maxAgeMs = QUOTE_UNLOAD_SAVE_MAX_AGE_MS
): QuoteUnloadSaveMarker | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(QUOTE_UNLOAD_SAVE_MARKER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as QuoteUnloadSaveMarker;
    if (parsed.quoteId !== quoteId) return null;
    if (Date.now() - parsed.ts > maxAgeMs) return null;
    if (!parsed.payloadJson?.trim()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearQuoteUnloadSaveMarker(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(QUOTE_UNLOAD_SAVE_MARKER_KEY);
  } catch {
    // ignore
  }
}

/** Parse unload payload after keepalive save; rejects malformed or partial JSON. */
export function parseValidatedUnloadSavePayload(
  payloadJson: string
): Record<string, unknown> | null {
  if (!payloadJson?.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(payloadJson);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    if (!Array.isArray(record.lineItems)) return null;
    return record;
  } catch {
    return null;
  }
}

export function tryReadQuoteUnloadSaveMarker(
  quoteId: string,
  maxAgeMs = QUOTE_UNLOAD_SAVE_MAX_AGE_MS
): QuoteUnloadSaveMarker | null {
  try {
    return readQuoteUnloadSaveMarker(quoteId, maxAgeMs);
  } catch {
    return null;
  }
}