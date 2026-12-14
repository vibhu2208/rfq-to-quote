import {
  canonicalizeProductCategory,
  formatCategoryDisplayLabel,
} from "@/lib/categories";

const UPPERCASE_SLUG_TOKENS = new Set([
  "cctv",
  "dvr",
  "nvr",
  "hd",
  "ip",
  "led",
  "ups",
  "ac",
  "tv",
  "it",
  "poe",
  "hdmi",
  "usb",
  "ifp",
  "ops",
  "mfp",
  "ssd",
  "hdd",
  "ram",
  "tft",
  "pc",
]);

const CATEGORY_KIND_SLUGS = new Set([
  "cctv",
  "monitor",
  "ifp",
  "printer",
  "scanner",
  "toner",
  "cartridge",
  "laptop",
  "desktop",
  "services",
  "software",
  "microsoft-software",
  "storage",
  "ups",
  "ram",
  "hdd",
  "ssd",
  "pendrive",
  "general",
  "misc",
]);

/** Format one kebab-case token for human display (acronyms, MP, CAT6, title case). */
export function formatProductKeySlugToken(segment: string): string {
  const raw = segment.trim();
  if (!raw) return "";
  const lower = raw.toLowerCase();
  if (/^\d+(?:\.\d+)?mp$/.test(lower)) return lower.toUpperCase();
  if (/^cat\d+[a-z]?$/.test(lower)) return lower.toUpperCase();
  if (lower === "poe") return "PoE";
  if (UPPERCASE_SLUG_TOKENS.has(lower)) return lower.toUpperCase();
  if (/^i[3579]$/.test(lower)) return lower.toUpperCase();
  if (/^\d+$/.test(lower)) return lower;
  if (lower.length <= 3 && /^[a-z]+$/.test(lower)) return lower.toUpperCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function preferredCategoryHeadline(category: string | null | undefined): string | null {
  const trimmed = (category || "").trim();
  if (!trimmed) return null;
  const canonical = canonicalizeProductCategory(trimmed);
  if (canonical) return formatCategoryDisplayLabel(canonical);
  if (!trimmed.includes("-") && trimmed.length > 0) {
    return formatCategoryDisplayLabel(trimmed);
  }
  return null;
}

/**
 * Turn a normalized vendor product key (e.g. `cctv-2mp-dome`) into a readable label.
 * Prefers a concrete taxonomy category name when supplied.
 */
export function formatProductKeyDisplayLabel(
  productKey: string,
  options?: { preferredCategory?: string | null }
): string {
  const key = productKey.trim();
  if (!key) return "";

  const segments = key.split("-").filter(Boolean);
  if (segments.length === 0) return key;

  const preferredHeadline = preferredCategoryHeadline(options?.preferredCategory);
  const formatted = segments.map(formatProductKeySlugToken);

  if (preferredHeadline && segments.length > 0) {
    formatted[0] = preferredHeadline;
  }

  const useCategorySeparator =
    segments.length > 1 &&
    (CATEGORY_KIND_SLUGS.has(segments[0].toLowerCase()) || Boolean(preferredHeadline));

  if (useCategorySeparator) {
    return `${formatted[0]} · ${formatted.slice(1).join(" ")}`;
  }
  return formatted.join(" ");
}