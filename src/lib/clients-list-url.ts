import { normalizePartySearchQuery } from "@/lib/party-search";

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

export function buildClientsListCommittedSearch(input: {
  q: string;
  type: string;
  gst: string;
  vendor: string;
  page: number;
}): string {
  const params = new URLSearchParams();
  const trimmedQ = normalizePartySearchQuery(input.q);
  if (trimmedQ) params.set("q", trimmedQ);
  const type = input.type.trim();
  if (type) params.set("type", type);
  const gst = input.gst.trim();
  if (gst) params.set("gst", gst);
  const vendor = input.vendor.trim();
  if (vendor) params.set("vendor", vendor);
  if (input.page > 1) params.set("page", String(input.page));
  return params.toString();
}

export function parseClientsListUrlState(params: URLSearchParams): {
  q: string;
  type: string;
  gst: string;
  vendor: string;
} {
  return {
    q: params.get("q") || "",
    type: params.get("type") || "",
    gst: params.get("gst") || "",
    vendor: params.get("vendor") || "",
  };
}