import { extractRfqItems, type RfqRequirementItem } from "@/lib/rfq-items";

const HEURISTIC_PARSE_LINE_COUNT_SUMMARY =
  /^Heuristic parse found (\d+) lines? from the message text\.$/;

/** Summary sentence for multi-line heuristic parses (matches persisted `_meta.summary`). */
export function formatHeuristicParseLineCountSummary(lineCount: number): string {
  return `Heuristic parse found ${lineCount} line${lineCount === 1 ? "" : "s"} from the message text.`;
}

/**
 * Adjust stale heuristic `_meta.summary` counts so they match workspace line tables.
 */
export function reconcileHeuristicParseSummary(
  summary: string | null | undefined,
  displayedLineCount: number
): string | null | undefined {
  if (summary == null || summary === "") return summary;
  const match = summary.trim().match(HEURISTIC_PARSE_LINE_COUNT_SUMMARY);
  if (!match) return summary;
  const storedCount = Number(match[1]);
  if (!Number.isFinite(storedCount) || storedCount === displayedLineCount) {
    return summary;
  }
  return formatHeuristicParseLineCountSummary(displayedLineCount);
}

/** Requirement lines shown in the RFQ workspace (state, then parser fallback). */
export function resolveRfqWorkspaceRequirements(
  workspaceRequirements: RfqRequirementItem[],
  parsedSpecs: unknown,
  rawText?: string | null
): RfqRequirementItem[] {
  if (workspaceRequirements.length > 0) return workspaceRequirements;
  return extractRfqItems(parsedSpecs, rawText ?? undefined);
}

function sortRequirementLines(lines: RfqRequirementItem[]): RfqRequirementItem[] {
  return [...lines].sort((a, b) => a.lineNumber - b.lineNumber);
}

/**
 * Workspace requirement lines for display: parsed/state lines, then per-line matches
 * when the parser produced no rows but the catalog workspace already has lines.
 */
export function resolveRfqWorkspaceRequirementsForDisplay(input: {
  workspaceRequirements: RfqRequirementItem[];
  itemMatchRequirements: RfqRequirementItem[];
  parsedSpecs: unknown;
  rawText?: string | null;
}): RfqRequirementItem[] {
  const parsed = resolveRfqWorkspaceRequirements(
    input.workspaceRequirements,
    input.parsedSpecs,
    input.rawText
  );
  if (parsed.length > 0) return parsed;
  if (input.itemMatchRequirements.length > 0) {
    return sortRequirementLines(input.itemMatchRequirements);
  }
  return [];
}

/** Catalog / workspace line count shared by Requested products, Matches, and Products. */
export function rfqWorkspaceCatalogMatchCount(
  flatCatalogMatches: number,
  itemMatchLineCount: number
): number {
  return Math.max(0, flatCatalogMatches, itemMatchLineCount);
}

/** Product count label on the Matches summary card. */
export function rfqMatchesCardProductCount(
  flatCatalogMatches: number,
  itemMatchLineCount: number
): number {
  return itemMatchLineCount > 0 ? itemMatchLineCount : Math.max(0, flatCatalogMatches);
}

export type RfqWorkspaceMatchSubtitle = {
  itemLineCount: number;
  selectedForQuote: number;
  saved: number;
  suggested: number;
  unmapped: number;
  unpriced: number;
  flatCatalogMatches: number;
  legacySelectedCount: number;
  keywordCount: number;
};

/** Subtitle under the Matches card — keeps line and selection counts aligned. */
export function rfqWorkspaceMatchCardSubtitle(input: RfqWorkspaceMatchSubtitle): string {
  if (input.itemLineCount > 0) {
    return `${input.selectedForQuote}/${input.itemLineCount} selected · ${input.unmapped} unmapped · ${input.unpriced} unpriced`;
  }
  const catalogCount = rfqWorkspaceCatalogMatchCount(
    input.flatCatalogMatches,
    input.itemLineCount
  );
  if (catalogCount > 0 && input.legacySelectedCount > 0) {
    return `${input.legacySelectedCount} product${
      input.legacySelectedCount === 1 ? "" : "s"
    } for quote`;
  }
  if (catalogCount > 0) {
    return `${input.legacySelectedCount}/${catalogCount} for quote`;
  }
  if (input.keywordCount > 0) {
    return `${input.keywordCount} keyword${input.keywordCount === 1 ? "" : "s"}`;
  }
  return "Select products to generate quote";
}

export type RfqRequestedProductsCardCopy = {
  headline: string;
  detail: string;
  detailsDisabled: boolean;
};

/** Summary copy for the workspace "Requested products" card. */
export function rfqRequestedProductsCardCopy(input: {
  workspaceRequirements: RfqRequirementItem[];
  itemMatchRequirements?: RfqRequirementItem[];
  parsedSpecs: unknown;
  rawText?: string | null;
  catalogMatchCount: number;
}): RfqRequestedProductsCardCopy {
  const lines = resolveRfqWorkspaceRequirementsForDisplay({
    workspaceRequirements: input.workspaceRequirements,
    itemMatchRequirements: input.itemMatchRequirements ?? [],
    parsedSpecs: input.parsedSpecs,
    rawText: input.rawText,
  });
  if (lines.length > 0) {
    return {
      headline: `${lines.length} line${lines.length === 1 ? "" : "s"}`,
      detail: lines
        .slice(0, 2)
        .map((req) => req.description)
        .join(" · "),
      detailsDisabled: false,
    };
  }
  const matchCount = rfqWorkspaceCatalogMatchCount(
    input.catalogMatchCount,
    input.itemMatchRequirements?.length ?? 0
  );
  if (matchCount > 0) {
    return {
      headline: "No parsed lines",
      detail: `${matchCount} catalog match${matchCount === 1 ? "" : "es"} — add a line or pick products`,
      detailsDisabled: false,
    };
  }
  return {
    headline: "None yet",
    detail: "Parse the RFQ to extract line items",
    detailsDisabled: true,
  };
}

function catalogMatchCountLabel(count: number): string {
  const n = Math.max(0, count);
  return `${n} catalog match${n === 1 ? "" : "es"}`;
}

/** Subtitle under "Requested products" in the Details dialog. */
export function rfqRequestedProductsModalSubtitle(input: {
  workspaceRequirements: RfqRequirementItem[];
  itemMatchRequirements?: RfqRequirementItem[];
  parsedSpecs: unknown;
  rawText?: string | null;
  catalogMatchCount: number;
}): string {
  const lines = resolveRfqWorkspaceRequirementsForDisplay({
    workspaceRequirements: input.workspaceRequirements,
    itemMatchRequirements: input.itemMatchRequirements ?? [],
    parsedSpecs: input.parsedSpecs,
    rawText: input.rawText,
  });
  if (lines.length > 0) {
    return `${lines.length} line${lines.length === 1 ? "" : "s"} extracted from this RFQ`;
  }
  const matchCount = rfqWorkspaceCatalogMatchCount(
    input.catalogMatchCount,
    input.itemMatchRequirements?.length ?? 0
  );
  if (matchCount > 0) {
    return `No parsed lines · ${catalogMatchCountLabel(matchCount)}`;
  }
  return "0 lines extracted from this RFQ";
}

/** Empty-state body in the Details dialog when there are no parsed lines. */
export function rfqRequestedProductsModalEmptyBody(input: {
  workspaceRequirements: RfqRequirementItem[];
  itemMatchRequirements?: RfqRequirementItem[];
  parsedSpecs: unknown;
  rawText?: string | null;
  catalogMatchCount: number;
}): string {
  const lines = resolveRfqWorkspaceRequirementsForDisplay({
    workspaceRequirements: input.workspaceRequirements,
    itemMatchRequirements: input.itemMatchRequirements ?? [],
    parsedSpecs: input.parsedSpecs,
    rawText: input.rawText,
  });
  if (lines.length > 0) {
    return "";
  }
  const matchCount = rfqWorkspaceCatalogMatchCount(
    input.catalogMatchCount,
    input.itemMatchRequirements?.length ?? 0
  );
  if (matchCount > 0) {
    const avail =
      matchCount === 1 ? "is available below" : "are available below";
    return `No parsed lines yet — ${catalogMatchCountLabel(matchCount)} ${avail}. Add a missing line above, pick from catalog matches, or re-parse the RFQ.`;
  }
  return "No requested products yet. Re-parse the RFQ to extract line items.";
}