"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  fetchLeadsList,
  leadsKeys,
  serializeLeadsListFilters,
  type LeadsListFilters,
} from "@/lib/leads/query";
import { leadsListDateScopeMatchesFilters } from "@/lib/leads/date-scope-pending";

function dateScopeKey(f: LeadsListFilters) {
  return `${f.datePreset || "all"}|${f.dateFrom || ""}|${f.dateTo || ""}`;
}

/** Exported for unit tests — avoid stale totals when the date chip changes. */
export function shouldKeepLeadsListPlaceholder(
  prev: LeadsListFilters | undefined,
  next: LeadsListFilters
) {
  if (!prev) return false;
  if (dateScopeKey(prev) !== dateScopeKey(next)) return false;
  if (prev.sort !== next.sort || prev.dir !== next.dir) return false;
  if (
    prev.intakeKind !== next.intakeKind ||
    prev.stage !== next.stage ||
    prev.priority !== next.priority ||
    prev.channel !== next.channel ||
    prev.q !== next.q
  ) {
    return false;
  }
  return true;
}

export type LeadsListStaleCheck = () => string;

export function useLeadsList(
  filters: LeadsListFilters,
  enabled = true,
  getActiveFilterKey?: LeadsListStaleCheck
) {
  const filterKey = serializeLeadsListFilters(filters);
  return useQuery({
    queryKey: leadsKeys.list(filters),
    queryFn: async ({ signal }) => {
      const requestKey = filterKey;
      const data = await fetchLeadsList(filters, signal);
      if (getActiveFilterKey && getActiveFilterKey() !== requestKey) {
        throw new DOMException("Stale leads list filters", "AbortError");
      }
      if (!leadsListDateScopeMatchesFilters(data.filters, filters)) {
        throw new DOMException("Stale leads list response scope", "AbortError");
      }
      return data;
    },
    placeholderData: (previousData, previousQuery) => {
      const prevKey = previousQuery?.queryKey?.[2];
      if (typeof prevKey !== "string" || prevKey !== filterKey) {
        return undefined;
      }
      const prevFilters = previousQuery?.meta?.filters as
        | LeadsListFilters
        | undefined;
      if (!shouldKeepLeadsListPlaceholder(prevFilters, filters)) {
        return undefined;
      }
      return keepPreviousData(previousData);
    },
    meta: { filters },
    enabled,
    refetchOnMount: (query) => query.state.data === undefined,
  });
}