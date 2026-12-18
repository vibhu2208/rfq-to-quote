import type { Product } from "@prisma/client";
import { loadCatalogProductsForMatchSnapshot } from "@/lib/active-catalog";
import type { HybridCatalogMatchResult } from "@/lib/hybrid-catalog-match";
import { decimalToNumber } from "@/lib/decimal-to-number";
import { catalogSellPrice } from "@/lib/product-price-calc";
import {
  extractKeywords,
  flattenRequirementMatches,
  type ProductMatch,
  type RequirementMatch,
} from "@/lib/product-match";
import { extractRfqItems } from "@/lib/rfq-items";
import {
  parseConvertSuggestionSnapshot,
  tryConvertLinesFromSuggestionSnapshot,
  type ConvertSuggestionSnapshotLine,
} from "@/lib/convert-quote-suggestion-snapshot";
import type { QuoteFromRfqLine } from "@/lib/quote-from-rfq";

type RfqMatchSnapshotInput = {
  updatedAt: Date;
  parsedCategory?: string | null;
  parsedSpecs?: unknown;
  subject?: string | null;
  rawText?: string;
  convertSuggestionSnapshot?: unknown;
};

function productMatchFromCatalogRow(product: Product, score: number): ProductMatch {
  return {
    product: {
      id: product.id,
      code: product.code,
      name: product.name,
      description: product.description,
      unit: product.unit,
      offerPrice: catalogSellPrice(product),
      lastPrice: decimalToNumber(product.lastPrice) || null,
      taxRate: decimalToNumber(product.taxRate),
      brand: product.brand,
      category: product.category,
      modelNo: product.modelNo,
    },
    score,
    matchedTokens: [],
  };
}

/** Snapshot is only usable for /matches when every parsed requirement line is represented. */
export function convertSuggestionSnapshotCoversRfqLines(
  rfq: Pick<RfqMatchSnapshotInput, "parsedSpecs" | "rawText">,
  lines: ConvertSuggestionSnapshotLine[] | QuoteFromRfqLine[]
): boolean {
  const requirements = extractRfqItems(rfq.parsedSpecs, rfq.rawText);
  if (requirements.length === 0 || lines.length === 0) return false;
  const reqIds = new Set(requirements.map((row) => row.lineNumber));
  const snapIds = new Set(
    lines
      .map((line) => line.rfqLineId)
      .filter((id): id is number => id != null && id > 0)
  );
  if (reqIds.size !== snapIds.size) return false;
  for (const id of reqIds) {
    if (!snapIds.has(id)) return false;
  }
  return true;
}

/**
 * Rebuild weighted /matches payload from a stored convertSuggestionSnapshot
 * (same staleness rules as drawer convert src=snapshot) without catalog re-match.
 */
export function hybridCatalogMatchFromSuggestionSnapshot(
  rfq: RfqMatchSnapshotInput,
  products: Product[]
): HybridCatalogMatchResult | null {
  const parsed = parseConvertSuggestionSnapshot(rfq.convertSuggestionSnapshot);
  if (!parsed || !tryConvertLinesFromSuggestionSnapshot(rfq)) return null;
  if (!convertSuggestionSnapshotCoversRfqLines(rfq, parsed.lines)) return null;
  if (!parsed.lineAlternatives?.length) return null;

  const altsByLine = new Map(
    parsed.lineAlternatives.map((row) => [row.rfqLineId, row.alternatives])
  );

  const byProductId = new Map(products.map((row) => [row.id, row]));
  const lineById = new Map(
    parsed.lines
      .filter((line) => line.rfqLineId != null)
      .map((line) => [line.rfqLineId as number, line])
  );

  const requirements = extractRfqItems(rfq.parsedSpecs, rfq.rawText);
  const keywords = extractKeywords({
    parsedCategory: rfq.parsedCategory,
    parsedSpecs: rfq.parsedSpecs,
    subject: rfq.subject ?? undefined,
    rawText: rfq.rawText,
  });

  const itemMatches: RequirementMatch[] = requirements.map((requirement) => {
    const alts = altsByLine.get(requirement.lineNumber) ?? [];
    const matches: ProductMatch[] = [];
    for (const alt of alts) {
      const product = byProductId.get(alt.productId);
      if (product) matches.push(productMatchFromCatalogRow(product, alt.score));
    }
    if (matches.length === 0) {
      const snap = lineById.get(requirement.lineNumber);
      const productId = snap?.productId?.trim();
      if (productId) {
        const product = byProductId.get(productId);
        if (product) matches.push(productMatchFromCatalogRow(product, 0));
      }
    }
    return {
      lineNumber: requirement.lineNumber,
      requirement,
      keywords: [],
      matches,
    };
  });

  return {
    keywords,
    requirements,
    itemMatches,
    matches: flattenRequirementMatches(itemMatches),
    reranked: false,
    aiEligible: false,
  };
}

/** Snapshot path for GET /matches when convertSuggestionSnapshot is current. */
export async function tryHybridCatalogMatchFromSuggestionSnapshot(
  rfq: RfqMatchSnapshotInput
): Promise<HybridCatalogMatchResult | null> {
  const products = await loadCatalogProductsForMatchSnapshot(rfq.convertSuggestionSnapshot);
  if (!products?.length) return null;
  return hybridCatalogMatchFromSuggestionSnapshot(rfq, products);
}