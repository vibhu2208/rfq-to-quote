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