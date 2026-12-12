export function vendorsListFiltersActive(
  debouncedQ: string,
  activeFilter: string
): boolean {
  return Boolean(debouncedQ.trim()) || activeFilter !== "all";
}

export function vendorsListRangeSummary(input: {
  total: number;
  from: number;
  to: number;
  pending: boolean;
}): string {
  const { total, from, to, pending } = input;
  if (total === 0) return "0 vendors";
  if (pending) return `${from}–${to} of …`;
  return `${from}–${to} of ${total}`;
}

export function vendorsListEmptyStateMessage(filtersActive: boolean): string {
  return filtersActive ? "No matching vendors" : "No vendors found";
}