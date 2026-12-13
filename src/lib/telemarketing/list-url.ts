import { parseProductsPageParam } from "@/lib/products-list-url";

export function telemarketingListUrlPath(params: URLSearchParams): string {
  const qs = params.toString();
  return qs ? `/telemarketing?${qs}` : "/telemarketing";
}

/** 1-based page index from `?page=` (defaults to 1). */
export function telemarketingPageFromSearchParams(
  params: URLSearchParams
): number {
  return parseProductsPageParam(params.get("page"));
}

export function patchTelemarketingListUrlPage(
  params: URLSearchParams,
  pageOneBased: number
): void {
  if (pageOneBased <= 1) params.delete("page");
  else params.set("page", String(pageOneBased));
}

export function shouldResetTelemarketingPageOnSearch(
  previousDebounced: string,
  nextDebounced: string
): boolean {
  return previousDebounced !== nextDebounced;
}