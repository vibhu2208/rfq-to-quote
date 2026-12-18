import type { VendorPriceMatch } from "@/lib/vendor-line-price";
import { vendorPricedLineNumbers, vendorUnitCostForLine } from "@/lib/vendor-line-price";

export type RfqVendorLineMatch = VendorPriceMatch & {
  matchedKeywords?: string[];
  score?: number;
};

export type VendorLineFilterOptions = {
  /** @deprecated Prefer `isManualVendorMatch` — manual rows carry `matchedKeywords: ["manual"]`. */
  manualVendorIds?: ReadonlySet<string>;
};

export function isManualVendorMatch(match: RfqVendorLineMatch): boolean {
  return match.matchedKeywords?.includes("manual") ?? false;
}

/** Line numbers from auto-match coverage (sorted). */
export function vendorAutoMatchedLineNumbers(match: RfqVendorLineMatch): number[] {
  return (match.matchedLines || [])
    .map((line) => line.lineNumber)
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
}

/** Whether this vendor is relevant when a single RFQ line is in focus. */
export function vendorMatchesRfqLine(
  match: RfqVendorLineMatch,
  lineNumber: number,
  options?: VendorLineFilterOptions
): boolean {
  if (isManualVendorMatch(match)) return true;
  if (options?.manualVendorIds?.has(match.vendor.id)) return true;

  const autoLines = vendorAutoMatchedLineNumbers(match);
  if (autoLines.includes(lineNumber)) return true;

  if (vendorUnitCostForLine(match, lineNumber) != null) return true;

  const outreachLines = match.outreach?.requestedLineNumbers;
  if (outreachLines?.includes(lineNumber)) return true;

  return false;
}

export function filterVendorMatchesForRfqLine(
  matches: RfqVendorLineMatch[],
  lineNumber: number,
  options?: VendorLineFilterOptions
): RfqVendorLineMatch[] {
  return matches.filter((match) => vendorMatchesRfqLine(match, lineNumber, options));
}

export function countVendorMatchesForRfqLine(
  matches: RfqVendorLineMatch[],
  lineNumber: number,
  options?: VendorLineFilterOptions
): number {
  return filterVendorMatchesForRfqLine(matches, lineNumber, options).length;
}

/** True when some vendors only match lines other than `lineNumber`. */
export function rfqVendorPanelNeedsLineScopeToggle(
  matches: RfqVendorLineMatch[],
  lineNumber: number,
  options?: VendorLineFilterOptions
): boolean {
  if (matches.length === 0) return false;
  const forLine = filterVendorMatchesForRfqLine(matches, lineNumber, options);
  return forLine.length < matches.length;
}

/** Human label for matched line chips in "All lines" mode. */
export function formatVendorMatchedLinesLabel(lineNumbers: number[]): string {
  const sorted = [...new Set(lineNumbers)].sort((a, b) => a - b);
  if (sorted.length === 0) return "";
  if (sorted.length === 1) return `Line ${sorted[0]}`;
  return `Lines ${sorted.join(", ")}`;
}

/** Lines to show on a vendor row when viewing all lines (auto-match + priced). */
export function vendorDisplayMatchedLineNumbers(match: RfqVendorLineMatch): number[] {
  const auto = vendorAutoMatchedLineNumbers(match);
  const priced = vendorPricedLineNumbers(match);
  return [...new Set([...auto, ...priced])].sort((a, b) => a - b);
}