import type { QuoteListFilters } from "@/lib/quote-list";
import { quoteListQuery } from "@/lib/quote-list";

export type QuoteTextFilterFields = Pick<QuoteListFilters, "q" | "client" | "min" | "max">;

export const QUOTE_TEXT_FILTER_DEBOUNCE_MS = 300;

/** Build list URL from current text filter ref values plus static filter props. */
export function quoteListHrefForTextFilters(
  base: QuoteListFilters,
  text: QuoteTextFilterFields
): string {
  return quoteListQuery({
    ...base,
    q: text.q,
    client: text.client,
    min: text.min,
    max: text.max,
    page: 1,
  });
}

export type PendingQuoteListNav = {
  generation: number;
  href: string;
};

/**
 * After the router updates `filters` from the URL, decide whether the input may adopt the URL.
 * Returns "ack_own" when this navigation was ours and inputs must not change.
 */
export function resolveQuoteListUrlEcho(
  filters: QuoteListFilters,
  text: QuoteTextFilterFields,
  pending: PendingQuoteListNav | null,
  navGeneration: number
): "ack_own" | "stale_recommit" | "sync_external" {
  const href = quoteListQuery(filters);
  const intendedHref = quoteListHrefForTextFilters(filters, text);
  if (pending && href === pending.href) {
    if (pending.generation === navGeneration) return "ack_own";
    return "stale_recommit";
  }
  if (pending && pending.generation < navGeneration) {
    return "stale_recommit";
  }
  if (pending && href !== pending.href && intendedHref !== href) {
    return "stale_recommit";
  }
  const urlText = {
    q: filters.q,
    client: filters.client,
    min: filters.min,
    max: filters.max,
  };
  if (
    urlText.q === text.q &&
    urlText.client === text.client &&
    urlText.min === text.min &&
    urlText.max === text.max
  ) {
    return "ack_own";
  }
  return "sync_external";
}