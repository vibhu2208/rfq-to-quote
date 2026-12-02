/** RFQ workspace may POST convert-quote as soon as the RFQ shell is on screen. */
export function rfqConvertQuoteClickable(input: {
  loading: boolean;
  hasRfq: boolean;
  busy: string;
}): boolean {
  if (input.loading || !input.hasRfq) return false;
  if (input.busy && input.busy !== "quote") return false;
  return true;
}