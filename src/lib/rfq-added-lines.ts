import type { RfqRequirementItem } from "@/lib/rfq-items";

/** Persisted `productSelections.addedLines` row (optional qty/unit on read). */
export type SavedAddedLine = {
  lineNumber: number;
  description: string;
  quantity?: number | null;
  unit?: string | null;
};

/** Normalize persisted `productSelections.addedLines` for the RFQ workspace. */
export function asAddedLinesFromSelections(
  rows: SavedAddedLine[] | null | undefined
): RfqRequirementItem[] {
  return (rows || [])
    .filter((row) => row.description?.trim())
    .map((row) => ({
      lineNumber: row.lineNumber,
      description: row.description.trim(),
      quantity: row.quantity && row.quantity > 0 ? row.quantity : 1,
      unit: row.unit?.trim() || "pcs",
    }));
}

/** Whether saved product selections contain user-added requirement lines. */
export function savedSelectionsIncludeAddedLines(
  saved: { addedLines?: SavedAddedLine[] | null } | null | undefined
): boolean {
  return asAddedLinesFromSelections(saved?.addedLines).length > 0;
}