import type { RequirementMatch } from "@/lib/product-match";
import type { ProductSelectionsPayload } from "@/lib/rfq-product-selections-payload";
import {
  confirmedLineNumbers,
  type LineSelectionSource,
} from "@/lib/rfq-line-selection";
import {
  firstWorkspaceAutoBindMatch,
  isStrongCatalogSuggestion,
  requirementMatchText,
  restoreVisibleLineSelection,
  sortMatchesByScore,
  type CatalogStockLookup,
} from "@/lib/rfq-workspace";

export function extraProductIdsByLine(
  selections: ProductSelectionsPayload | null | undefined
): Record<number, string[]> {
  const out: Record<number, string[]> = {};
  for (const extra of selections?.extras ?? []) {
    if (extra.lineNumber == null) continue;
    const line = extra.lineNumber;
    if (!out[line]) out[line] = [];
    if (extra.product?.id) out[line].push(extra.product.id);
  }
  return out;
}

export function parseStoredProductSelections(
  raw: unknown
): ProductSelectionsPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (!row.lineSelection || typeof row.lineSelection !== "object") {
    return null;
  }
  return {
    lineSelection: row.lineSelection as Record<string, string>,
    selectionSource: (row.selectionSource as Record<string, LineSelectionSource>) ?? {},
    lineVendorSelection:
      (row.lineVendorSelection as Record<string, string>) ?? {},
    selectedIds: Array.isArray(row.selectedIds)
      ? (row.selectedIds as string[])
      : [],
    extras: Array.isArray(row.extras)
      ? (row.extras as ProductSelectionsPayload["extras"])
      : [],
    addedLines: Array.isArray(row.addedLines)
      ? (row.addedLines as ProductSelectionsPayload["addedLines"])
      : [],
    clearedLineNumbers: Array.isArray(row.clearedLineNumbers)
      ? (row.clearedLineNumbers as number[])
      : [],
  };
}

/**
 * Picks the catalog product for convert-quote when the workspace has no saved
 * picks — mirrors RFQ workspace auto + strong suggestions.
 */
export function pickConvertCatalogMatch(
  item: RequirementMatch,
  lineSelection: Record<number, string>,
  stockLookup?: CatalogStockLookup
) {
  const requirementText = requirementMatchText(item.requirement);
  const lineNumber = item.requirement.lineNumber;

  const selectedId = lineSelection[lineNumber];
  if (selectedId) {
    const selected = item.matches.find((m) => m.product.id === selectedId);
    if (selected) return selected;
  }

  const autoBind = firstWorkspaceAutoBindMatch(
    item.matches,
    requirementText,
    stockLookup
  );
  if (autoBind) return autoBind;

  const top = sortMatchesByScore(item.matches, stockLookup)[0];
  if (top && isStrongCatalogSuggestion(top, requirementText)) {
    return top;
  }

  return undefined;
}

export function pickOverallConvertMatch(
  matches: RequirementMatch["matches"],
  subject: string,
  stockLookup?: CatalogStockLookup
) {
  const text = subject.trim();
  const autoBind = firstWorkspaceAutoBindMatch(matches, text, stockLookup);
  if (autoBind) return autoBind;
  const top = sortMatchesByScore(matches, stockLookup)[0];
  if (top && isStrongCatalogSuggestion(top, text)) return top;
  return undefined;
}

export function buildConvertLineSelectionFromMatches(
  itemMatches: RequirementMatch[],
  productSelections: ProductSelectionsPayload | null | undefined,
  stockLookup?: CatalogStockLookup
): Record<number, string> {
  const saved = productSelections?.lineSelection ?? {};
  const selectionSource = productSelections?.selectionSource ?? {};
  const confirmed = confirmedLineNumbers(saved, selectionSource);
  const extraIdsByLine = extraProductIdsByLine(productSelections);
  const items = itemMatches.map((item) => ({
    lineNumber: item.requirement.lineNumber,
    requirementText: requirementMatchText(item.requirement),
    matches: item.matches,
  }));

  return restoreVisibleLineSelection({
    saved,
    items,
    extraIdsByLine,
    autoWhenEmpty: true,
    confirmedLines: confirmed,
    stockLookup,
  });
}