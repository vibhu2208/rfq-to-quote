import type { ProductsActiveFilter } from "@/lib/products-list-empty";

export function parseProductsActiveFilterParam(
  raw: string | null | undefined
): ProductsActiveFilter {
  if (raw === "true") return "true";
  if (raw === "false") return "false";
  return "all";
}

/** Write or remove `active` on list query params (`all` → omit param). */
export function applyProductsActiveFilterToSearchParams(
  params: URLSearchParams,
  activeFilter: ProductsActiveFilter
): void {
  if (activeFilter === "all") params.delete("active");
  else params.set("active", activeFilter);
}

export function parseProductsPageParam(raw: string | null | undefined): number {
  const n = Number(raw || "1");
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

/**
 * True when `?page=` should be rewritten (invalid, non-canonical, or omitted page 1).
 */
export function oneBasedListPageParamNeedsNormalize(
  raw: string | null | undefined,
  parsedPage: number = parseProductsPageParam(raw)
): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return false;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 1) return true;
  const floored = Math.floor(n);
  if (floored !== n) return true;
  if (floored === 1) return true;
  if (String(floored) !== trimmed) return true;
  return parsedPage !== floored;
}

export function patchOneBasedListPageParam(
  params: URLSearchParams,
  pageOneBased: number
): void {
  if (pageOneBased <= 1) params.delete("page");
  else params.set("page", String(pageOneBased));
}

/** 1-based page index clamped to valid range for a known total (empty list → page 1). */
export function clampOneBasedListPage(
  page: number,
  total: number,
  pageSize: number
): number {
  const parsed = parseProductsPageParam(String(page));
  if (pageSize < 1) return 1;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return Math.min(Math.max(parsed, 1), totalPages);
}

export function oneBasedListPageSlice(input: {
  page: number;
  total: number;
  pageSize: number;
}): { page: number; totalPages: number; from: number; to: number } {
  const page = clampOneBasedListPage(input.page, input.total, input.pageSize);
  const totalPages = Math.max(1, Math.ceil(input.total / input.pageSize) || 1);
  const from =
    input.total === 0 ? 0 : (page - 1) * input.pageSize + 1;
  const to = Math.min(page * input.pageSize, input.total);
  return { page, totalPages, from, to };
}

export function shouldResetProductsPageOnSearch(
  previousDebounced: string,
  nextDebounced: string
): boolean {
  return previousDebounced !== nextDebounced;
}

export function buildProductsListCommittedSearch(input: {
  q: string;
  page: number;
  active?: ProductsActiveFilter;
}): string {
  const params = new URLSearchParams();
  const trimmedQ = input.q.trim();
  if (trimmedQ) params.set("q", trimmedQ);
  applyProductsActiveFilterToSearchParams(params, input.active ?? "all");
  if (input.page > 1) params.set("page", String(input.page));
  return params.toString();
}

export function parseProductsListUrlState(params: URLSearchParams): {
  q: string;
  active: ProductsActiveFilter;
} {
  return {
    q: params.get("q") || "",
    active: parseProductsActiveFilterParam(params.get("active")),
  };
}