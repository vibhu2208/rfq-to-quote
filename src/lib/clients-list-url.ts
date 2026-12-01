export { parseProductsPageParam as parseClientsPageParam } from "@/lib/products-list-url";

export function shouldResetClientsPageOnSearch(
  previousDebounced: string,
  nextDebounced: string
): boolean {
  return previousDebounced !== nextDebounced;
}

export function clientsListUrlPath(params: URLSearchParams): string {
  const qs = params.toString();
  return qs ? `/clients?${qs}` : "/clients";
}