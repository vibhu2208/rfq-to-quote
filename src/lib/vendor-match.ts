import {
  canonicalizeProductCategory,
  categoriesCompatible,
  dominantProductCategory,
  inferProductCategoryFromText,
  isLooseVendorCategory,
  isUncategorizedCategory,
  relatedProductCategories,
  resolveProductCategory,
} from "@/lib/categories";
import { extractKeywords, tokenize, tokensLooselyMatch } from "@/lib/product-match";
import {
  isSpecificProductKey,
  normalizeProductKey,
} from "@/lib/product-key";
import {
  extractRfqItems,
  requirementSearchText,
  type RfqRequirementItem,
} from "@/lib/rfq-items";
import { filterVendorKeywords } from "@/lib/vendor-keywords";
import { normalizeKeywords } from "@/lib/vendor-schema";
import { classifyVendorLedgerHead } from "@/lib/vendor-ledger-head";

export type VendorMatchInput = {
  parsedCategory?: string | null;
  parsedSpecs?: unknown;
  subject?: string;
  rawText?: string;
};

export type VendorLineQuote = {
  lineNumber: number;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number | null;
  lineTotal: number | null;
  productKey: string;
};

export type VendorContactMatch = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  isPrimary: boolean;
  vendorCategoryId?: string | null;
};

export type VendorMatch = {
  vendor: {
    id: string;
    name: string;
    phone: string;
    email: string;
    whatsappId: string;
    preferredChannel: "EMAIL" | "WHATSAPP";
    contacts: VendorContactMatch[];
  };
  category: string;
  subcategory: string;
  matchedKeywords: string[];
  score: number;
  productKey: string;
  lastPrice: number | null;
  lastQuotedAt: string | null;
  /** RFQ lines this vendor exactly covers (category + keyword). */
  matchedLines: VendorLineQuote[];
  /** Sum of last known unit prices × qty for covered lines (when available). */
  estimatedTotal: number | null;
};

function categoriesEqual(a?: string | null, b?: string | null): boolean {
  return categoriesCompatible(a, b);
}

/** Ledger / expense party names that must not appear as RFQ vendor suggestions. */
export function isLedgerExpenseVendorName(name: string): boolean {
  if (!name.trim()) return true;
  return classifyVendorLedgerHead(name);
}

export const vendorMatchWhere = { active: true, isLedgerHead: false as const };

export function vendorExplicitKeywords(keywords: unknown): string[] {
  return filterVendorKeywords(normalizeKeywords(keywords));
}

/**
 * Company-name tokens that appear in Misc vendor keywords and also in RFQ
 * specs (e.g. "phantom power", "6 zone", "50MP camera"). Ignore these when
 * matching uncategorized vendors so UPS firms don't win speaker lines.
 */
const WEAK_VENDOR_KEYWORDS = new Set([
  "power",
  "input",
  "output",
  "zone",
  "camera",
  "mic",
  "mike",
  "line",
  "card",
  "usb",
  "sd",
  "fm",
  "dsp",
  "ram",
  "ssd",
  "hdd",
  "wifi",
  "lan",
  "oem",
  "ops",
  "gen",
  "android",
  "windows",
  "core",
  "octa",
  "warranty",
  "installation",
  "india",
  "private",
  "limited",
  "pvt",
  "ltd",
  "llp",
  "solutions",
  "technologies",
  "technology",
  "tech",
  "system",
  "systems",
  "services",
  "service",
  "company",
  "enterprises",
  "enterprise",
  "international",
  "corp",
  "corporation",
  "industries",
  "industry",
  "group",
  "trading",
  "traders",
  "electronics",
  "electrical",
  "equipment",
  "equipments",
  "general",
  "global",
  "world",
  "digital",
  "media",
  "info",
  "infotech",
  "it",
  "communications",
  "communication",
]);

/** Single-token Misc hits that are enough on their own (brands / head nouns). */
const HIGH_VALUE_VENDOR_KEYWORDS = new Set([
  "interactive",
  "viewsonic",
  "harman",
  "ahuja",
  "jbl",
  "jabra",
  "phillips",
  "philips",
  "microphone",
  "speakerphone",
  "speakers",
  "speaker",
  "ifp",
  "ifpd",
  "smartboard",
  "cisco",
  "syrotech",
  "samsung",
  "lg",
  "dell",
  "hp",
  "lenovo",
  "epson",
  "canon",
  "hikvision",
  "dahua",
  "cpplus",
]);

export function isStrongVendorKeyword(keyword: string): boolean {
  const value = keyword.trim().toLowerCase();
  if (value.length < 3) return false;
  if (WEAK_VENDOR_KEYWORDS.has(value)) return false;
  // Pure numbers / account codes from imports are not product signals.
  if (/^\d+$/.test(value)) return false;
  return true;
}

function isHighValueVendorKeyword(keyword: string): boolean {
  const value = keyword.trim().toLowerCase();
  if (HIGH_VALUE_VENDOR_KEYWORDS.has(value)) return true;
  // Long brand-like tokens (e.g. "viewsonic" already listed; catch others).
  return value.length >= 8 && isStrongVendorKeyword(value);
}

function looseVendorKeywordEvidence(strongExplicit: string[]): boolean {
  if (strongExplicit.length >= 2) return true;
  return strongExplicit.some(isHighValueVendorKeyword);
}

/** Concrete category for an RFQ line: parsed label, else description cues. */
export function resolveLineCategory(
  item: Pick<RfqRequirementItem, "description" | "brand" | "category">,
  rfqCategory?: string | null
): string | null {
  const text = [item.description, item.brand].filter(Boolean).join(" ");
  const fromItem = resolveProductCategory(item.category, text);
  if (fromItem && fromItem !== "Misc") return fromItem;

  const fromRfq = canonicalizeProductCategory(rfqCategory);
  return fromRfq || null;
}

/**
 * Phrase-aware keyword overlap.
 * Vendor maps often store "ip camera" / "interactive flat panel" as one keyword
 * while RFQ text is tokenized — require all phrase tokens to be present.
 */
function exactKeywordOverlap(
  rfqKeywords: string[],
  vendorKeywords: string[]
): string[] {
  const rfqSet = new Set(rfqKeywords);
  const matched: string[] = [];
  for (const vk of vendorKeywords) {
    if (vk.length < 2) continue;
    const phraseTokens = tokenize(vk);
    if (phraseTokens.length > 1) {
      const allPresent = phraseTokens.every(
        (token) =>
          rfqSet.has(token) ||
          rfqKeywords.some((rk) => tokensLooselyMatch(rk, token))
      );
      if (allPresent) matched.push(vk);
      continue;
    }
    const hit = rfqKeywords.some(
      (rk) => rk === vk || tokensLooselyMatch(rk, vk)
    );
    if (hit) matched.push(vk);
  }
  return [...new Set(matched)];
}

export function itemKeywords(item: RfqRequirementItem, rfqCategory?: string | null): string[] {
  return extractKeywords({
    parsedSpecs: {
      description: item.description,
      brand: item.brand,
    },
    subject: requirementSearchText(item),
  });
}

/** Shared key builder for match lookup and vendor price-history writes. */
export function productKeyForLine(
  item: Pick<RfqRequirementItem, "description" | "brand" | "category">,
  rfqCategory?: string | null
): string {
  const category = resolveLineCategory(item, rfqCategory);
  return normalizeProductKey({
    parsedCategory: category || item.category || rfqCategory,
    parsedSpecs: {
      description: item.description,
      brand: item.brand,
      category,
    },
    subject: item.description,
  });
}

export type CategoryScore = {
  vendorCategoryId: string;
  category: string;
  subcategory: string;
  matchedKeywords: string[];
  score: number;
};

/** Exported for unit tests — scores one vendor taxonomy row against one RFQ line. */
export function scoreVendorCategoryForItem(input: {
  vendorCategory: {
    id: string;
    category: string;
    subcategory: string;
    keywords: unknown;
    mapPriority?: number;
    isPreferred?: boolean;
  };
  itemCategory: string | null | undefined;
  rfqCategory: string | null | undefined;
  rfqKeywords: string[];
  precomputed?: {
    explicitKeywords: string[];
    labelTokens: string[];
    subcategoryTokens: string[];
  };
}): CategoryScore | null {
  const { vendorCategory, itemCategory, rfqCategory, rfqKeywords } = input;
  const targetCategory =
    canonicalizeProductCategory(itemCategory) ||
    canonicalizeProductCategory(rfqCategory);
  const exactCategory = categoriesEqual(vendorCategory.category, targetCategory);
  const looseVendor = isLooseVendorCategory(vendorCategory.category);

  // Concrete vendor categories must match the line; Misc/Hardware may fall through
  // to keyword evidence (most of the imported catalog is Misc).
  if (targetCategory && !exactCategory && !looseVendor) {
    return null;
  }

  const explicitKeywords =
    input.precomputed?.explicitKeywords ??
    vendorExplicitKeywords(vendorCategory.keywords);
  const labelTokens =
    input.precomputed?.labelTokens ??
    tokenize(`${vendorCategory.category} ${vendorCategory.subcategory}`);
  const matchedExplicit = exactKeywordOverlap(rfqKeywords, explicitKeywords);
  const matchedLabel = exactKeywordOverlap(rfqKeywords, labelTokens);
  const matchedKeywords = [...new Set([...matchedExplicit, ...matchedLabel])];

  const subcategoryTokens =
    input.precomputed?.subcategoryTokens ??
    tokenize(vendorCategory.subcategory || "");
  const subcategoryHit =
    subcategoryTokens.length > 0 &&
    subcategoryTokens.every((token) =>
      rfqKeywords.some((kw) => kw === token || tokensLooselyMatch(kw, token))
    );

  const strongExplicit = matchedExplicit.filter(isStrongVendorKeyword);

  if (!exactCategory) {
    // Loose / uncategorized vendor rows: require distinctive keyword evidence
    // (brand / product tokens), not component specs like ram/ssd/wifi.
    if (
      !looseVendorKeywordEvidence(strongExplicit) &&
      !subcategoryHit
    ) {
      return null;
    }
  }
  // Exact category is enough to include the vendor; keywords only improve rank
  // (covers brand/model lines like "Dell Latitude 5540" under LAPTOP).

  const mapRow = input.vendorCategory as {
    mapPriority?: number;
    isPreferred?: boolean;
  };
  const score =
    (exactCategory ? 20 : 0) +
    (exactCategory ? matchedExplicit.length : strongExplicit.length) * 6 +
    // Ignore Misc/Hardware label-token hits — they are not product signals.
    (exactCategory || !looseVendor ? matchedLabel.length * 3 : 0) +
    (subcategoryHit ? 10 : 0) +
    (mapRow.isPreferred ? 25 : 0) +
    Math.min(15, Math.max(0, mapRow.mapPriority ?? 0));

  if (score <= 0) return null;

  return {
    vendorCategoryId: vendorCategory.id,
    // Surface the RFQ line category when the vendor map is only Misc.
    category:
      !exactCategory && looseVendor && targetCategory
        ? targetCategory
        : vendorCategory.category,
    subcategory: vendorCategory.subcategory,
    matchedKeywords: exactCategory ? matchedKeywords : strongExplicit,
    score,
  };
}

/** Best vendor taxonomy row for the lines being emailed (subject / body Category). */
export function pickOutreachCategory(input: {
  items: Array<Pick<RfqRequirementItem, "description" | "brand" | "category">>;
  vendorCategories: Array<{
    category: string;
    subcategory: string;
    keywords?: unknown;
  }>;
  rfqCategory?: string | null;
}): string {
  const lineCategories = input.items
    .map((item) => resolveLineCategory(item, input.rfqCategory))
    .filter((value): value is string => Boolean(value));

  const dominant = dominantProductCategory(lineCategories);
  if (dominant) {
    const vendorHasDominant = input.vendorCategories.some((row) =>
      categoriesEqual(row.category, dominant)
    );
    if (vendorHasDominant || input.vendorCategories.length === 0) {
      return dominant;
    }
  }

  let best: CategoryScore | null = null;
  for (const item of input.items) {
    const keywords = extractKeywords({
      parsedCategory: resolveLineCategory(item, input.rfqCategory),
      parsedSpecs: {
        description: item.description,
        brand: item.brand,
        category: item.category,
      },
      subject: requirementSearchText({
        lineNumber: 1,
        description: item.description,
        quantity: 1,
        unit: "pcs",
        brand: item.brand,
        category: item.category,
      }),
    });
    for (const vendorCategory of input.vendorCategories) {
      const scored = scoreVendorCategoryForItem({
        vendorCategory: {
          id: "outreach",
          category: vendorCategory.category,
          subcategory: vendorCategory.subcategory,
          keywords: vendorCategory.keywords,
        },
        itemCategory: resolveLineCategory(item, input.rfqCategory),
        rfqCategory: input.rfqCategory,
        rfqKeywords: keywords,
      });
      if (scored && (!best || scored.score > best.score)) {
        best = scored;
      }
    }
  }
  if (best) return best.category;

  const rfqResolved = canonicalizeProductCategory(input.rfqCategory);
  if (rfqResolved) return rfqResolved;

  const firstVendor = input.vendorCategories.find(
    (row) => !isUncategorizedCategory(row.category)
  );
  return firstVendor?.category || resolveProductCategory(input.rfqCategory);
}

