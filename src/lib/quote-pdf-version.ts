/** Milliseconds since epoch for cache-busting quote PDF preview fetches. */
export function quotePdfVersionMs(updatedAt: Date | string): string {
  const ms =
    typeof updatedAt === "string"
      ? Date.parse(updatedAt)
      : updatedAt.getTime();
  return String(Number.isFinite(ms) ? ms : Date.now());
}

export function quotePdfEtag(quoteId: string, updatedAt: Date | string): string {
  return `"${quoteId}:${quotePdfVersionMs(updatedAt)}"`;
}

export type QuotePdfRequestOptions = {
  preview?: boolean;
  versionMs?: number | string | null;
};

export function buildQuotePdfRequestUrl(
  quoteId: string,
  options?: QuotePdfRequestOptions
): string {
  const params = new URLSearchParams();
  if (options?.preview) params.set("preview", "1");
  if (
    options?.versionMs != null &&
    String(options.versionMs).trim() !== ""
  ) {
    params.set("v", String(options.versionMs));
  }
  const qs = params.toString();
  return `/api/quotes/${encodeURIComponent(quoteId)}/pdf${qs ? `?${qs}` : ""}`;
}