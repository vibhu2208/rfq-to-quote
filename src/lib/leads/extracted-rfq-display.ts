import { extractRfqItems, type RfqRequirementItem } from "@/lib/rfq-items";

export type LeadExtractedRfqSource = {
  parsedSpecs?: unknown | null;
  rawText?: string | null;
};

/** Canonical extracted RFQ lines for a lead — same rules as RFQ workspace / convert quote. */
export function leadExtractedRfqItems(
  lead: LeadExtractedRfqSource
): RfqRequirementItem[] {
  return extractRfqItems(lead.parsedSpecs ?? null, lead.rawText ?? undefined);
}

export function leadExtractedRfqLineCount(lead: LeadExtractedRfqSource): number {
  return leadExtractedRfqItems(lead).length;
}

/** Collapsed meta / list chip, e.g. `4 lines`. */
export function formatLeadExtractedRfqLineCount(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) return null;
  return `${count} line${count === 1 ? "" : "s"}`;
}

/**
 * List rows ship truncated `rawText` and omit `parsedSpecs`; drawer placeholder uses that snapshot.
 * Prefer the server-computed count until full drawer detail (parsedSpecs + full rawText) is loaded.
 */
export function leadExtractedRfqLineCountForDisplay(
  lead: LeadExtractedRfqSource & { extractedRfqLineCount?: number | null }
): number {
  if (lead.parsedSpecs != null) {
    return leadExtractedRfqLineCount(lead);
  }
  if (
    typeof lead.extractedRfqLineCount === "number" &&
    Number.isFinite(lead.extractedRfqLineCount)
  ) {
    return Math.max(0, lead.extractedRfqLineCount);
  }
  return leadExtractedRfqLineCount(lead);
}