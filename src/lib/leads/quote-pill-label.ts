export type LeadQuotePillInput = {
  status: string;
  sentAt?: string | null;
  grandTotal: number | string;
  version: number;
};

function formatQuoteStatusLabel(status: string): string {
  return status.replaceAll("_", " ");
}

function normalizeTokenKey(token: string): string {
  return token.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Case-insensitive dedupe while preserving first-seen display casing. */
export function dedupeLeadQuotePillTokens(tokens: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tokens) {
    const token = raw.trim();
    if (!token) continue;
    const key = normalizeTokenKey(token);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(token);
  }
  return out;
}

export function formatMoneyToken(
  grandTotal: number | string,
  money: (value: number) => string
): string {
  const n = typeof grandTotal === "number" ? grandTotal : Number(grandTotal);
  return money(Number.isFinite(n) ? n : 0);
}

/**
 * Subtitle under the quote number in leads tables (status, amount, version).
 * Avoids repeating the same status in different casings (e.g. DRAFT · draft).
 */
export function formatLeadQuotePillSubtitle(
  quote: LeadQuotePillInput,
  money: (value: number) => string
): string {
  const tokens: string[] = [formatQuoteStatusLabel(quote.status)];

  const showAmount = Boolean(quote.sentAt) || quote.status !== "DRAFT";
  if (showAmount) {
    tokens.push(formatMoneyToken(quote.grandTotal, money));
  }

  if (quote.version > 1) {
    tokens.push(`v${quote.version}`);
  }

  return dedupeLeadQuotePillTokens(tokens).join(" · ");
}