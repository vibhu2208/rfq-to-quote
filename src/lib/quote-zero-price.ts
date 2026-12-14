import { effectiveUnitPrice } from "@/lib/quote-discount";
import { isQuoteFreightDisplayLine } from "@/lib/quote-preview-display";

export type ZeroPricedLineInput = {
  key?: string;
  aliasName?: string | null;
  description?: string | null;
  unit?: string | null;
  qty?: number | null;
  unitPrice?: number | null;
  discountPercent?: number | null;
};

export type ZeroPricedLine = { name: string };

function lineName(line: ZeroPricedLineInput): string {
  return line.aliasName?.trim() || line.description?.trim() || "";
}

function lineLabel(line: ZeroPricedLineInput, index: number): string {
  const raw = lineName(line).replace(/\s+/g, " ");
  const short = raw.length > 80 ? `${raw.slice(0, 77)}…` : raw;
  return short ? `Line ${index + 1}: ${short}` : `Line ${index + 1}`;
}

/** Lines that would print a zero unit rate. Empty placeholder rows are ignored. */
export function zeroPricedQuoteLines(lines: ZeroPricedLineInput[]): ZeroPricedLine[] {
  const flagged: ZeroPricedLine[] = [];
  lines.forEach((line, index) => {
    const name = lineName(line);
    // Unnamed placeholder rows (including a blank qty-1 line) are not a priced export.
    if (!name) return;
    const net = effectiveUnitPrice(Number(line.unitPrice) || 0, line.discountPercent);
    if (net > 0) return;
    flagged.push({ name: lineLabel(line, index) });
  });
  return flagged;
}

export function zeroPricedExportMessage(lines: ZeroPricedLine[]): string {
  const shown = lines.slice(0, 6);
  const extra = lines.length - shown.length;
  const list = shown.map((line) => `• ${line.name}`).join("\n");
  const more = extra > 0 ? `\n• ${extra} more` : "";
  const noun = lines.length === 1 ? "line" : "lines";
  return `This PDF includes ${lines.length} zero-priced ${noun}:\n${list}${more}\n\nZero rates are allowed. Continue with the PDF?`;
}

/**
 * Ask before a final PDF download or print. Returns true when there is nothing
 * to flag or the user confirms. Does not block ₹0 lines by itself.
 */
export function confirmZeroPricedExport(
  lines: ZeroPricedLineInput[],
  confirmFn: (message: string) => boolean
): boolean {
  const flagged = zeroPricedQuoteLines(lines);
  if (flagged.length === 0) return true;
  return confirmFn(zeroPricedExportMessage(flagged));
}

function previewLineHasContent(line: ZeroPricedLineInput): boolean {
  return Boolean(lineName(line));
}

/** 1-based line numbers in the quote preview table with ₹0 net unit price (excludes freight). */
export function zeroPricedQuotePreviewLineNumbers(
  lines: ZeroPricedLineInput[]
): number[] {
  const flagged: number[] = [];
  lines.forEach((line, index) => {
    if (
      isQuoteFreightDisplayLine({
        key: line.key,
        description: line.description ?? undefined,
        unit: line.unit,
      })
    ) {
      return;
    }
    if (!previewLineHasContent(line)) return;
    const net = effectiveUnitPrice(Number(line.unitPrice) || 0, line.discountPercent);
    if (net > 0) return;
    flagged.push(index + 1);
  });
  return flagged;
}

function formatPreviewLineList(nums: number[]): string {
  if (nums.length <= 2) return nums.join(", ");
  return `${nums.slice(0, -1).join(", ")}, and ${nums[nums.length - 1]}`;
}

/** Amber banner copy for quote preview — null when nothing to warn. */
export function zeroPricedQuotePreviewWarningMessage(
  lines: ZeroPricedLineInput[]
): string | null {
  const nums = zeroPricedQuotePreviewLineNumbers(lines);
  if (nums.length === 0) return null;
  const list = formatPreviewLineList(nums);
  if (nums.length === 1) {
    return `Line ${list} has ₹0 unit price — verify pricing before sending`;
  }
  return `Lines ${list} have ₹0 unit price — verify pricing before sending`;
}
