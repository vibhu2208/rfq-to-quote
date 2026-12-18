import { parseProductsPageParam } from "@/lib/products-list-url";

export function telemarketingAddressBarSearch(): string {
  if (typeof window === "undefined") return "";
  const raw = window.location.search;
  return raw.startsWith("?") ? raw.slice(1) : raw;
}

export function telemarketingListUrlPath(params: URLSearchParams): string {
  const qs = params.toString();
  return qs ? `/telemarketing?${qs}` : "/telemarketing";
}

/** 1-based page index from `?page=` (defaults to 1; invalid / non-positive → 1). */
export function telemarketingPageFromSearchParams(
  params: URLSearchParams
): number {
  return parseProductsPageParam(params.get("page"));
}

export function telemarketingPageFromLocation(
  fallbackParams?: URLSearchParams
): number {
  if (typeof window !== "undefined") {
    return telemarketingPageFromSearchParams(
      new URLSearchParams(telemarketingAddressBarSearch())
    );
  }
  return telemarketingPageFromSearchParams(
    fallbackParams ?? new URLSearchParams()
  );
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

/** True when list/API query inputs changed (filters, sort, view) — page should reset. */
export function shouldResetTelemarketingPageOnListQueryChange(
  previousListQueryBase: string,
  nextListQueryBase: string
): boolean {
  return previousListQueryBase !== nextListQueryBase;
}

export function buildTelemarketingListCommittedSearch(input: {
  q: string;
  page: number;
}): string {
  const params = new URLSearchParams();
  const trimmedQ = input.q.trim();
  if (trimmedQ) params.set("q", trimmedQ);
  if (input.page > 1) params.set("page", String(input.page));
  return params.toString();
}

export function parseTelemarketingListUrlState(params: URLSearchParams): { q: string } {
  return { q: params.get("q") || "" };
}