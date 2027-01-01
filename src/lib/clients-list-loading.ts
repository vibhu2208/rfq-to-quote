/** Prefer the total from the latest settled list response (range label) over stale count state. */
export function clientsListEffectiveTotal(
  total: number,
  rangeLabel: { total: number } | null | undefined
): number {
  if (rangeLabel && Number.isFinite(rangeLabel.total)) return rangeLabel.total;
  return total;
}

/** Count pill beside the /clients heading while list requests are in flight. */
export function clientsListCountPillText(
  loading: boolean,
  total: number,
  hasCachedRows: boolean
): string {
  if (loading && !hasCachedRows) return "…";
  if (loading) return `${total} · Loading…`;
  return String(total);
}

/** True when stale rows should dim and the table is considered busy. */
export function clientsListTableIsBusy(
  loading: boolean,
  hasCachedRows: boolean
): boolean {
  return loading && hasCachedRows;
}