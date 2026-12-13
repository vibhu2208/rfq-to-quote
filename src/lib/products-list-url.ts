export function parseProductsPageParam(raw: string | null | undefined): number {
  const n = Number(raw || "1");
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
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