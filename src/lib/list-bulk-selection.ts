import type { QuoteListFilters } from "@/lib/quote-list";
import { quoteListQuery } from "@/lib/quote-list";
import {
  serializeLeadsListFilters,
  type LeadsListFilters,
} from "@/lib/leads/query";

/** Reset quote table bulk selection when any list filter/sort/search changes. */
export function quoteListBulkSelectionKey(filters: QuoteListFilters): string {
  return quoteListQuery({ ...filters, page: 1 });
}

/** Reset leads workbench bulk selection when any list filter/sort/search changes. */
export function leadsListBulkSelectionKey(filters: LeadsListFilters): string {
  return serializeLeadsListFilters({
    ...filters,
    skip: 0,
  });
}