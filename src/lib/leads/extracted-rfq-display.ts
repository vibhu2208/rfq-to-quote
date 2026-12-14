import {
  extractRfqItems,
  stripRedundantStandaloneQtyLinesFromText,
  type RfqRequirementItem,
} from "@/lib/rfq-items";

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

/** Whether a single lead-level quantity pill is meaningful (not when multiple line items exist). */
export function shouldShowLeadRequirementQtyPill(lineCount: number): boolean {
  return Number.isFinite(lineCount) && lineCount > 0 && lineCount <= 1;
}

export function formatLeadRequirementQtyPill(quantity: number): string | null {
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  const label = Number.isInteger(quantity) ? String(quantity) : String(quantity);
  return `Qty ${label}`;
}

function parsedSpecsRootQuantity(parsedSpecs: unknown): number | null {
  if (!parsedSpecs || typeof parsedSpecs !== "object") return null;
  const qty = (parsedSpecs as Record<string, unknown>).quantity;
  if (typeof qty !== "number" || !Number.isFinite(qty) || qty <= 0) return null;
  return qty;
}

/**
 * Lead-level quantity for a single-line requirement (parsedSpecs root qty or sole extracted line).
 * Ignores collapsed root quantity when multiple extracted lines are present.
 */
export function leadRequirementHeadlineQuantity(
  lead: LeadExtractedRfqSource
): number | null {
  const items = leadExtractedRfqItems(lead);
  if (items.length > 1) return null;
  if (items.length === 1) {
    const q = items[0]?.quantity;
    return typeof q === "number" && Number.isFinite(q) && q > 0 ? q : null;
  }
  return parsedSpecsRootQuantity(lead.parsedSpecs);
}

/** Label for the requirement / extracted-RFQ qty pill, or null when hidden. */
export function leadRequirementQtyPillLabel(
  lead: LeadExtractedRfqSource & { extractedRfqLineCount?: number | null }
): string | null {
  const lineCount = leadExtractedRfqLineCountForDisplay(lead);
  if (!shouldShowLeadRequirementQtyPill(lineCount)) return null;
  const qty = leadRequirementHeadlineQuantity(lead);
  if (qty == null) return null;
  return formatLeadRequirementQtyPill(qty);
}

/** Requirement textarea display — omits redundant standalone qty lines on multi-item leads. */
export function leadRequirementRawTextForDisplay(
  lead: LeadExtractedRfqSource & {
    rawText?: string | null;
    extractedRfqLineCount?: number | null;
  }
): string {
  const raw = lead.rawText ?? "";
  const lineCount = leadExtractedRfqLineCountForDisplay(lead);
  if (shouldShowLeadRequirementQtyPill(lineCount)) return raw;
  return stripRedundantStandaloneQtyLinesFromText(raw);
}