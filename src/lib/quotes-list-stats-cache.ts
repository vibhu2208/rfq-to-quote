import { revalidateTag } from "next/cache";

/** Filtered quote list counts and totals (/quotes header + status chips). */
export const QUOTE_LIST_STATS_TAG = "quote-list-stats";

/** Global needs-assistance KPI on the quotes list. */
export const QUOTE_ASSIST_KPI_TAG = "quote-assist-kpi";

/** Bust list KPI caches after any quote create, delete, or list-visible field change. */
export function invalidateQuoteListCaches(): void {
  revalidateTag(QUOTE_LIST_STATS_TAG, { expire: 0 });
  revalidateTag(QUOTE_ASSIST_KPI_TAG, { expire: 0 });
}