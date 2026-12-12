import { tokenize } from "@/lib/product-match";

/** Generic business / legal tokens that are poor RFQ match signals. */
export const VENDOR_KEYWORD_STOPWORDS = new Set([
  "pvt",
  "ltd",
  "limited",
  "llp",
  "inc",
  "corp",
  "co",
  "company",
  "enterprises",
  "enterprise",
  "traders",
  "trading",
  "exports",
  "export",
  "imports",
  "import",
  "industries",
  "industry",
  "solutions",
  "services",
  "systems",
  "div",
  "division",
  "india",
  "international",
  "global",
  "group",
  "associates",
  "agencies",
  "agency",
  "and",
  "the",
  "of",
  "for",
  "it",
]);

/** Short tokens that may still identify a vendor or product line. */
export const VENDOR_KEYWORD_SHORT_ALLOWLIST = new Set([
  "ac",
  "dc",
  "ip",
  "hd",
  "pc",
  "tv",
  "4k",
  "5g",
]);

function normalizeKeywordToken(token: string): string {
  return token
    .trim()
    .toLowerCase()
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "");
}

export function isVendorKeywordStopword(token: string): boolean {
  const value = normalizeKeywordToken(token);
  if (!value) return true;
  if (VENDOR_KEYWORD_STOPWORDS.has(value)) return true;
  if (value.length <= 2 && !VENDOR_KEYWORD_SHORT_ALLOWLIST.has(value)) return true;
  return false;
}

function filterToken(token: string): string | null {
  const value = normalizeKeywordToken(token);
  if (!value || isVendorKeywordStopword(value)) return null;
  return value;
}

/**
 * Drops noisy company-name and generic business tokens from vendor keyword lists.
 * Phrase keywords keep only surviving tokens (e.g. "ip camera" → "ip camera").
 */
export function filterVendorKeywords(keywords: string[]): string[] {
  const out: string[] = [];
  for (const raw of keywords) {
    const trimmed = String(raw || "").trim().toLowerCase();
    if (!trimmed) continue;
    const parts = trimmed.split(/\s+/);
    const kept = parts.map(filterToken).filter((t): t is string => Boolean(t));
    if (kept.length === 0) continue;
    out.push(parts.length > 1 ? kept.join(" ") : kept[0]!);
  }
  return [...new Set(out)];
}

/** Keywords auto-derived from a vendor company / trade name. */
export function extractVendorKeywordsFromName(name: string): string[] {
  return filterVendorKeywords(tokenize(name));
}
