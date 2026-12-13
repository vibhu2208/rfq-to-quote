/** ISO date string for linked-quote list rows (prefers last update). */
export function rfqLinkedQuoteDisplayDate(quote: {
  updatedAt?: string | null;
  createdAt?: string | null;
}): string | null {
  const raw = quote.updatedAt ?? quote.createdAt ?? null;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : raw;
}

export function rfqLinkedQuoteGrandTotalNumber(
  grandTotal: unknown
): number | null {
  if (grandTotal == null) return null;
  if (typeof grandTotal === "number") {
    return Number.isFinite(grandTotal) ? grandTotal : null;
  }
  if (typeof grandTotal === "string") {
    const n = Number(grandTotal);
    return Number.isFinite(n) ? n : null;
  }
  if (
    typeof grandTotal === "object" &&
    grandTotal !== null &&
    "toNumber" in grandTotal &&
    typeof (grandTotal as { toNumber: () => number }).toNumber === "function"
  ) {
    const n = (grandTotal as { toNumber: () => number }).toNumber();
    return Number.isFinite(n) ? n : null;
  }
  return null;
}