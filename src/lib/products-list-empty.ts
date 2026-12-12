export type ProductsActiveFilter = "all" | "true" | "false";

export function productsListFiltersActive(
  debouncedQ: string,
  activeFilter: ProductsActiveFilter
): boolean {
  return Boolean(debouncedQ.trim()) || activeFilter !== "all";
}

export function productsListRangeSummary(input: {
  total: number;
  from: number;
  to: number;
  pending: boolean;
  hasRowSlice: boolean;
}): string {
  const { total, from, to, pending, hasRowSlice } = input;
  if (total === 0) return "0 products";
  if (pending && hasRowSlice) return `${from}–${to} of …`;
  return `${from}–${to} of ${total}`;
}

export function productsListEmptyStateMessage(filtersActive: boolean): string {
  return filtersActive ? "No matching products" : "No products found";
}