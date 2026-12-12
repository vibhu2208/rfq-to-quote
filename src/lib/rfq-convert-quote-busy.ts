export const RFQ_CONVERT_QUOTE_BUSY = "quote" as const;

/** After draft-sync preview (or preview error), re-enable Update draft / Confirm update. */
export function clearRfqConvertQuoteBusy(busy: string): string {
  return busy === RFQ_CONVERT_QUOTE_BUSY ? "" : busy;
}