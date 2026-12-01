import { catalogBindingLooksMismatched } from "@/lib/product-match";

/** How a line's catalog product was chosen (persisted in RFQ productSelections JSON). */
export type LineSelectionSource = "manual" | "auto";

export type LegacyLineSelectionContext = {
  lineNumber: number;
  requirementText: string;
  productId: string;
  productName: string;
  productDescription?: string;
  /** Saved product still appears in the current suggestion list or extras. */
  visibleInSuggestions: boolean;
  /** The matcher returned at least one catalog candidate for this line. */
  hasCatalogMatches: boolean;
};

/** Legacy persisted picks that disagree with current scoring are suggestions, not saved. */
export function legacyLineSelectionConflicts(ctx: LegacyLineSelectionContext): boolean {
  const productText = `${ctx.productName} ${ctx.productDescription || ""}`.trim();
  if (catalogBindingLooksMismatched(ctx.requirementText, productText)) {
    return true;
  }
  if (ctx.hasCatalogMatches && !ctx.visibleInSuggestions) {
    return true;
  }
  return false;
}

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
  selectionSource: Record<string, LineSelectionSource> | undefined | null,
  legacyContexts?: LegacyLineSelectionContext[]
): Set<number> {
  const byLine = new Map(
    (legacyContexts || []).map((row) => [row.lineNumber, row] as const)
  );
  const lines = new Set<number>();
  if (!lineSelection) return lines;
  for (const [key, productId] of Object.entries(lineSelection)) {
    if (!productId) continue;
    const lineNumber = Number(key);
    if (!Number.isFinite(lineNumber)) continue;
    const src = selectionSource?.[String(lineNumber)];
    if (src === "auto") continue;
    if (src === "manual") {
      lines.add(lineNumber);
      continue;
    }
    const legacy = byLine.get(lineNumber);
    if (legacy && legacy.productId === productId && legacyLineSelectionConflicts(legacy)) {
      continue;
    }
    if (isConfirmedLineSelection(lineNumber, selectionSource, true)) {
      lines.add(lineNumber);
    }
  }
  return lines;
}

/** Merge persisted selectionSource without inferring manual for legacy rows. */
export function mergeSelectionSourceWithSaved(
  lineSelection: Record<string, string> | undefined | null,
  selectionSource: Record<string, LineSelectionSource> | undefined | null
): Record<string, LineSelectionSource> {
  const merged: Record<string, LineSelectionSource> = { ...(selectionSource || {}) };
  void lineSelection;
  return merged;
}

export function buildLegacyLineSelectionContexts(input: {
  lineSelection: Record<number, string>;
  items: Array<{
    lineNumber: number;
    requirementText: string;
    matches: Array<{
      product: { id: string; name: string; description?: string | null };
    }>;
  }>;
  extraIdsByLine: Record<number, string[]>;
  extrasByProductId?: Map<
    string,
    { name: string; description?: string | null }
  >;
}): LegacyLineSelectionContext[] {
  const rows: LegacyLineSelectionContext[] = [];
  for (const [lineStr, productId] of Object.entries(input.lineSelection)) {
    const lineNumber = Number(lineStr);
    if (!Number.isFinite(lineNumber) || !productId) continue;
    const item = input.items.find((row) => row.lineNumber === lineNumber);
    if (!item) continue;
    const extraIds = new Set(input.extraIdsByLine[lineNumber] || []);
    const matchRow = item.matches.find((m) => m.product.id === productId);
    const extraMeta = input.extrasByProductId?.get(productId);
    const productName = matchRow?.product.name || extraMeta?.name || "";
    const productDescription =
      matchRow?.product.description || extraMeta?.description || "";
    rows.push({
      lineNumber,
      requirementText: item.requirementText,
      productId,
      productName,
      productDescription: productDescription || undefined,
      visibleInSuggestions:
        extraIds.has(productId) ||
        item.matches.some((m) => m.product.id === productId),
      hasCatalogMatches: item.matches.length > 0,
    });
  }
  return rows;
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