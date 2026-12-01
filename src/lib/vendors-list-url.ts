export { parseProductsPageParam as parseVendorsPageParam } from "@/lib/products-list-url";

export function shouldResetVendorsPageOnSearch(
  previousDebounced: string,
  nextDebounced: string
): boolean {
  return previousDebounced !== nextDebounced;
}

export function vendorsListUrlPath(params: URLSearchParams): string {
  const qs = params.toString();
  return qs ? `/vendors?${qs}` : "/vendors";
}