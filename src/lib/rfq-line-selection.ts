/** How a line's catalog product was chosen (persisted in RFQ productSelections JSON). */
export type LineSelectionSource = "manual" | "auto";

/**
 * User-confirmed lines must never be cleared by reload, re-match, or refresh.
 * Legacy saves without selectionSource treat every saved lineSelection as confirmed.
 */
export function isConfirmedLineSelection(
  lineNumber: number,
  selectionSource: Record<string, LineSelectionSource> | undefined | null,
  hasLineSelection: boolean
): boolean {
  if (!hasLineSelection) return false;
  const src = selectionSource?.[String(lineNumber)];
  if (src === "auto") return false;
  if (src === "manual") return true;
  return true;
}

export function confirmedLineNumbers(
  lineSelection: Record<string, string> | undefined | null,
  selectionSource: Record<string, LineSelectionSource> | undefined | null
): Set<number> {
  const lines = new Set<number>();
  if (!lineSelection) return lines;
  for (const [key, productId] of Object.entries(lineSelection)) {
    if (!productId) continue;
    const lineNumber = Number(key);
    if (!Number.isFinite(lineNumber)) continue;
    if (isConfirmedLineSelection(lineNumber, selectionSource, true)) {
      lines.add(lineNumber);
    }
  }
  return lines;
}

/** Treat existing persisted selections as user-confirmed when source is absent. */
export function mergeSelectionSourceWithSaved(
  lineSelection: Record<string, string> | undefined | null,
  selectionSource: Record<string, LineSelectionSource> | undefined | null
): Record<string, LineSelectionSource> {
  const merged: Record<string, LineSelectionSource> = { ...(selectionSource || {}) };
  if (!lineSelection) return merged;
  for (const [key, productId] of Object.entries(lineSelection)) {
    if (!productId) continue;
    if (merged[key] == null) merged[key] = "manual";
  }
  return merged;
}

export function pickConfirmedLineSelection(
  lineSelection: Record<string, string> | undefined | null,
  confirmed: Set<number>
): Record<number, string> {
  const out: Record<number, string> = {};
  if (!lineSelection) return out;
  for (const [key, productId] of Object.entries(lineSelection)) {
    const lineNumber = Number(key);
    if (!Number.isFinite(lineNumber) || !productId || !confirmed.has(lineNumber)) continue;
    out[lineNumber] = productId;
  }
  return out;
}