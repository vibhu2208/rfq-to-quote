/** Build query params for /admin/vendors from the current URL and desired tab/selection. */
export function buildVendorMappingQueryParams(
  current: URLSearchParams,
  next: {
    tab: "category" | "vendor";
    vendorId?: string;
    /** When on the vendor tab, keep this id if `next.vendorId` is omitted. */
    preserveVendorId?: string;
  }
): URLSearchParams {
  const params = new URLSearchParams(current.toString());
  if (next.tab === "vendor") {
    params.set("tab", "vendor");
  } else {
    params.delete("tab");
  }
  const vendorId = (next.vendorId ?? next.preserveVendorId ?? "").trim();
  if (next.tab === "vendor" && vendorId) {
    params.set("vendorId", vendorId);
  } else {
    params.delete("vendorId");
  }
  return params;
}

export function vendorMappingHref(
  pathname: string,
  current: URLSearchParams,
  next: {
    tab: "category" | "vendor";
    vendorId?: string;
    preserveVendorId?: string;
  }
): string {
  const params = buildVendorMappingQueryParams(current, next);
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}