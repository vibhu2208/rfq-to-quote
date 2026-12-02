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

/**
 * True when the toolbar should show "…" instead of stale counts/labels.
 *
 * `displayedScope` is the date scope last reflected in list payloads (`dataDateScope`).
 * `selectedScope` is the chip the user picked. When they match but a fetch is still
 * in flight for stale payload (e.g. re-selecting All time while a Today request resolves),
 * `scopeLoading && !listMatchesSelection` keeps the ellipsis visible.
 */
export function leadsDateFilterPending(
  pendingScope: string | null,
  displayedScope: string | null,
  selectedScope: string,
  opts?: {
    scopeLoading?: boolean;
    listMatchesSelection?: boolean;
  }
): boolean {
  const scopeLoading = Boolean(opts?.scopeLoading);
  const listMatchesSelection = opts?.listMatchesSelection !== false;

  if (selectedScope !== (displayedScope ?? "")) return true;

  if (scopeLoading && !listMatchesSelection) return true;

  if (pendingScope !== null) {
    if (pendingScope !== selectedScope) return true;
    if (displayedScope === null) return true;
    if (pendingScope !== displayedScope) return true;
    if (scopeLoading && !listMatchesSelection) return true;
  }

  return false;
}