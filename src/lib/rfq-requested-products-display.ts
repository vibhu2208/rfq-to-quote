import { extractRfqItems, type RfqRequirementItem } from "@/lib/rfq-items";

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