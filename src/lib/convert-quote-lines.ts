import type { QuoteFromRfqLine } from "@/lib/quote-from-rfq";

/**
 * Convert must emit one quote line per RFQ workspace line. The workspace may send
 * duplicate rows when manual picks exist in both itemMatches and addedLines.
 */
export function dedupeConvertLinesByRfqLineId<T extends Pick<QuoteFromRfqLine, "rfqLineId">>(
  lines: T[]
): T[] {
  const seen = new Set<number>();
  const out: T[] = [];
  for (const line of lines) {
    const id = line.rfqLineId;
    if (typeof id === "number") {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    out.push(line);
  }
  return out;
}