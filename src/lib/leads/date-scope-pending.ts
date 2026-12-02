import type { LeadsListFilters } from "@/lib/leads/query";

export function leadsDateScopeKey(
  datePreset: string,
  dateFrom: string,
  dateTo: string
): string {
  return `${datePreset || "all"}|${dateFrom || ""}|${dateTo || ""}`;
}

export function leadsDateScopeKeyFromFilters(
  filters: Pick<LeadsListFilters, "datePreset" | "dateFrom" | "dateTo">
): string {
  return leadsDateScopeKey(
    filters.datePreset || "all",
    filters.dateFrom || "",
    filters.dateTo || ""
  );
}

/**
 * Show "…" on date chips/totals while the UI selection does not match the list data scope yet.
 */
export function leadsListDateScopeMatchesFilters(
  filters: Pick<LeadsListFilters, "datePreset" | "dateFrom" | "dateTo"> | undefined,
  listFilters: Pick<LeadsListFilters, "datePreset" | "dateFrom" | "dateTo">
): boolean {
  if (!filters) return false;
  return (
    leadsDateScopeKeyFromFilters(filters) ===
    leadsDateScopeKeyFromFilters(listFilters)
  );
}

export function leadsDateFilterPending(
  pendingScope: string | null,
  displayedScope: string | null,
  selectedScope: string
): boolean {
  if (pendingScope !== null) {
    if (displayedScope === null) return true;
    return pendingScope !== displayedScope;
  }
  if (displayedScope === null) return false;
  return selectedScope !== displayedScope;
}