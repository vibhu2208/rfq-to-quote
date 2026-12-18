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

export type RfqRequestedProductsCardCopy = {
  headline: string;
  detail: string;
  detailsDisabled: boolean;
};

/** Summary copy for the workspace "Requested products" card. */
export function rfqRequestedProductsCardCopy(input: {
  workspaceRequirements: RfqRequirementItem[];
  parsedSpecs: unknown;
  rawText?: string | null;
  catalogMatchCount: number;
}): RfqRequestedProductsCardCopy {
  const lines = resolveRfqWorkspaceRequirements(
    input.workspaceRequirements,
    input.parsedSpecs,
    input.rawText
  );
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
  const matchCount = Math.max(0, input.catalogMatchCount);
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
  parsedSpecs: unknown;
  rawText?: string | null;
  catalogMatchCount: number;
}): string {
  const lines = resolveRfqWorkspaceRequirements(
    input.workspaceRequirements,
    input.parsedSpecs,
    input.rawText
  );
  if (lines.length > 0) {
    return `${lines.length} line${lines.length === 1 ? "" : "s"} extracted from this RFQ`;
  }
  const matchCount = Math.max(0, input.catalogMatchCount);
  if (matchCount > 0) {
    return `No parsed lines · ${catalogMatchCountLabel(matchCount)}`;
  }
  return "0 lines extracted from this RFQ";
}

/** Empty-state body in the Details dialog when there are no parsed lines. */
export function rfqRequestedProductsModalEmptyBody(input: {
  workspaceRequirements: RfqRequirementItem[];
  parsedSpecs: unknown;
  rawText?: string | null;
  catalogMatchCount: number;
}): string {
  const lines = resolveRfqWorkspaceRequirements(
    input.workspaceRequirements,
    input.parsedSpecs,
    input.rawText
  );
  if (lines.length > 0) {
    return "";
  }
  const matchCount = Math.max(0, input.catalogMatchCount);
  if (matchCount > 0) {
    const avail =
      matchCount === 1 ? "is available below" : "are available below";
    return `No parsed lines yet — ${catalogMatchCountLabel(matchCount)} ${avail}. Add a missing line above, pick from catalog matches, or re-parse the RFQ.`;
  }
  return "No requested products yet. Re-parse the RFQ to extract line items.";
}