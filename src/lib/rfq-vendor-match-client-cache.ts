const CACHE_PREFIX = "rfq-vendor-match:";

type CachedVendorPayload = {
  matches: unknown[];
  productKey?: string;
};

export function rfqVendorMatchClientCacheToken(
  rfqUpdatedAt: string,
  parsedCategory?: string | null
): string {
  const category = (parsedCategory || "").trim();
  return category ? `${rfqUpdatedAt}\0${category}` : rfqUpdatedAt;
}

export function clearRfqVendorMatchClientCache(rfqId: string): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem(`${CACHE_PREFIX}${rfqId}`);
  } catch {
    // ignore
  }
}

export function readRfqVendorMatchClientCache(
  rfqId: string,
  cacheToken: string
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
    if (parsed.rfqUpdatedAt !== cacheToken) return null;
    if (!Array.isArray(parsed.matches)) return null;
    return { matches: parsed.matches, productKey: parsed.productKey };
  } catch {
    return null;
  }
}

export function writeRfqVendorMatchClientCache(
  rfqId: string,
  cacheToken: string,
  payload: CachedVendorPayload
): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(
      `${CACHE_PREFIX}${rfqId}`,
      JSON.stringify({
        rfqUpdatedAt: cacheToken,
        matches: payload.matches,
        productKey: payload.productKey,
      })
    );
  } catch {
    // ignore quota errors
  }
}