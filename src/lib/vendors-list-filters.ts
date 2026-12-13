export type VendorsActiveFilter = "all" | "true" | "false";

/** Map `?status=ACTIVE|INACTIVE` (case-insensitive); unknown values → all. */
export function normalizeVendorsListStatusParam(
  raw: string | null | undefined
): VendorsActiveFilter {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "all";
  const upper = trimmed.toUpperCase();
  if (upper === "ACTIVE") return "true";
  if (upper === "INACTIVE") return "false";
  return "all";
}

export function parseVendorsListActiveFilter(
  searchParams: Pick<URLSearchParams, "get">
): VendorsActiveFilter {
  const fromStatus = normalizeVendorsListStatusParam(searchParams.get("status"));
  if (fromStatus !== "all") return fromStatus;
  const active = (searchParams.get("active") ?? "").trim();
  if (active === "true" || active === "false") return active;
  return "all";
}

export function vendorsListActiveFilterToStatusParam(
  filter: VendorsActiveFilter
): string | null {
  if (filter === "true") return "ACTIVE";
  if (filter === "false") return "INACTIVE";
  return null;
}

export function vendorsListStatusFilterIsActive(filter: VendorsActiveFilter): boolean {
  return filter !== "all";
}