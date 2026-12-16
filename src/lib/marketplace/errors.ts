const MARKETPLACE_SOURCES = ["Amazon", "Flipkart", "IndiaMART"] as const;
type MarketplaceSourceLabel = (typeof MARKETPLACE_SOURCES)[number];

const LINE_PREFIX_RE = /^Line\s+(\d+):\s*/i;

function looksLikeRawProviderDump(msg: string): boolean {
  return (
    /Apify error|openrouter|"error"\s*:|concurrent-runs|provider returned error|^\s*[{[]/i.test(msg) ||
    msg.length > 100
  );
}

function parseSourceAndPayload(body: string): {
  source: MarketplaceSourceLabel | "Marketplace";
  payload: string;
} {
  for (const source of MARKETPLACE_SOURCES) {
    const m = body.match(new RegExp(`^${source}\\s*:\\s*(.*)$`, "i"));
    if (m) return { source, payload: (m[1] || body).trim() };
  }
  const lower = body.toLowerCase();
  for (const source of MARKETPLACE_SOURCES) {
    const prefix = `${source.toLowerCase()} `;
    if (lower.startsWith(prefix)) {
      return { source, payload: body.slice(source.length).trim() };
    }
  }
  if (/flipkart/i.test(body)) return { source: "Flipkart", payload: body };
  if (/indiamart/i.test(body)) return { source: "IndiaMART", payload: body };
  if (/amazon/i.test(body)) return { source: "Amazon", payload: body };
  return { source: "Marketplace", payload: body };
}

/** Never show Apify JSON blobs or internal keys in the RFQ UI. */
export function friendlyMarketplaceSourceError(source: string, raw: string): string {
  const msg = String(raw || "").trim();
  if (!msg) return `${source} was skipped.`;

  if (/timed out after/i.test(msg)) {
    return `${source} timed out and was skipped. Try Refresh prices again.`;
  }
  if (/concurrent-runs-limit|rate limit|429/i.test(msg)) {
    return `${source} is busy right now and was skipped. Try again in a few minutes.`;
  }
  if (/APIFY_TOKEN is not configured/i.test(msg)) {
    return `${source} is not configured on this server.`;
  }
  if (/Apify error|unexpected response|"error"\s*:/i.test(msg) || /^\s*[{[]/.test(msg)) {
    return `${source} could not run and was skipped.`;
  }
  if (msg.length > 100) {
    return `${source} was skipped.`;
  }
  return `${source}: ${msg}`;
}

/** Re-map errors persisted before friendly copy was applied (optional `Line N:` prefix). */
export function friendlyMarketplaceStoredError(stored: string): string {
  const raw = String(stored || "").trim();
  if (!raw) return "";

  const lineMatch = raw.match(LINE_PREFIX_RE);
  const linePrefix = lineMatch ? `Line ${lineMatch[1]}: ` : "";
  const body = lineMatch ? raw.slice(lineMatch[0].length).trim() : raw;

  if (
    !looksLikeRawProviderDump(body) &&
    /was skipped|Try Refresh prices|Try again in a few minutes/i.test(body)
  ) {
    return raw;
  }

  const { source, payload } = parseSourceAndPayload(body);
  const friendly = friendlyMarketplaceSourceError(source, payload);
  return linePrefix + friendly;
}

export function sanitizeMarketplaceErrors(errors: string[] | undefined): string[] | undefined {
  if (!errors?.length) return undefined;
  const mapped = errors.map(friendlyMarketplaceStoredError).filter((msg) => msg.trim());
  return mapped.length > 0 ? mapped : undefined;
}