export type CachedQuotePdf = {
  buffer: Buffer;
  filename: string;
};

const MAX_ENTRIES = 24;
const cache = new Map<string, CachedQuotePdf>();

export function quotePdfCacheKey(quoteId: string, updatedAt: Date): string {
  return `${quoteId}:${updatedAt.toISOString()}`;
}

export function getCachedQuotePdf(key: string): CachedQuotePdf | undefined {
  return cache.get(key);
}

export function setCachedQuotePdf(key: string, value: CachedQuotePdf): void {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, value);
}

/** Test-only: clear in-memory PDF cache between cases. */
export function clearQuotePdfCacheForTests(): void {
  cache.clear();
}