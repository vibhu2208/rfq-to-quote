export { parseProductsPageParam as parseVendorsPageParam } from "@/lib/products-list-url";
import {
  parseVendorsListActiveFilter,
  vendorsListActiveFilterToStatusParam,
  type VendorsActiveFilter,
} from "@/lib/vendors-list-filters";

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

export function buildVendorsListCommittedSearch(input: {
  q: string;
  active: VendorsActiveFilter;
  page: number;
}): string {
  const params = new URLSearchParams();
  const trimmedQ = input.q.trim();
  if (trimmedQ) params.set("q", trimmedQ);
  const status = vendorsListActiveFilterToStatusParam(input.active);
  if (status) params.set("status", status);
  else if (input.active === "true" || input.active === "false") {
    params.set("active", input.active);
  }
  if (input.page > 1) params.set("page", String(input.page));
  return params.toString();
}

export function parseVendorsListUrlState(params: URLSearchParams): {
  q: string;
  active: VendorsActiveFilter;
} {
  return {
    q: params.get("q") || "",
    active: parseVendorsListActiveFilter(params),
  };
}