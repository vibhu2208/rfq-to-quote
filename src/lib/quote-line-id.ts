const UUID_WITH_DASHES =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UUID_HEX = /^[0-9a-f]{32}$/i;
/** Prisma `@default(cuid())` on QuoteLineItem — 25 chars, starts with `c`. */
const PRISMA_CUID = /^c[a-z0-9]{19,}$/i;
const EPHEMERAL_LINE_KEY = /^line-\d+$/;

/** Editor row key from `newKey()` — short base36, not a DB id. */
function looksLikeEphemeralClientLineKey(key: string): boolean {
  if (EPHEMERAL_LINE_KEY.test(key)) return true;
  return key.length > 0 && key.length < 12;
}

/** True when `key` is the persisted primary key for a quote line row. */
export function isPersistedQuoteLineId(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed || looksLikeEphemeralClientLineKey(trimmed)) return false;
  if (UUID_WITH_DASHES.test(trimmed)) return true;
  if (UUID_HEX.test(trimmed)) return true;
  if (PRISMA_CUID.test(trimmed)) return true;
  return false;
}

/** id field for PATCH payloads, or undefined for new / ephemeral rows. */
export function persistedQuoteLineIdFromKey(key: string): string | undefined {
  const trimmed = key.trim();
  return isPersistedQuoteLineId(trimmed) ? trimmed : undefined;
}