const CACHE_PREFIX = "rfq-vendor-match:";

type CachedVendorPayload = {
  matches: unknown[];
  productKey?: string;
};

export function readRfqVendorMatchClientCache(
  rfqId: string,
  rfqUpdatedAt: string
): CachedVendorPayload | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(`${CACHE_PREFIX}${rfqId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      rfqUpdatedAt?: string;
      matches?: unknown[];
      productKey?: string;
    };
    if (parsed.rfqUpdatedAt !== rfqUpdatedAt) return null;
    if (!Array.isArray(parsed.matches)) return null;
    return { matches: parsed.matches, productKey: parsed.productKey };
  } catch {
    return null;
  }
}

export function writeRfqVendorMatchClientCache(
  rfqId: string,
  rfqUpdatedAt: string,
  payload: CachedVendorPayload
): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(
      `${CACHE_PREFIX}${rfqId}`,
      JSON.stringify({
        rfqUpdatedAt,
        matches: payload.matches,
        productKey: payload.productKey,
      })
    );
  } catch {
    // ignore quota errors
  }
}