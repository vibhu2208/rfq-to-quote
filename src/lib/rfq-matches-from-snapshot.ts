import type { Product } from "@prisma/client";
import { peekActiveCatalogProducts } from "@/lib/active-catalog";
import type { HybridCatalogMatchResult } from "@/lib/hybrid-catalog-match";
import { decimalToNumber } from "@/lib/quotes";
import { catalogSellPrice } from "@/lib/product-price";
import {
  extractKeywords,
  flattenRequirementMatches,
  type ProductMatch,
  type RequirementMatch,
} from "@/lib/product-match";
import { extractRfqItems } from "@/lib/rfq-items";
import { HIGH_CONFIDENCE_MATCH_SCORE } from "@/lib/rfq-workspace";
import {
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

function productMatchFromCatalogRow(product: Product): ProductMatch {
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
    score: HIGH_CONFIDENCE_MATCH_SCORE,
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
  const snapshotLines = tryConvertLinesFromSuggestionSnapshot(rfq);
  if (!snapshotLines || !convertSuggestionSnapshotCoversRfqLines(rfq, snapshotLines)) {
    return null;
  }

  const byProductId = new Map(products.map((row) => [row.id, row]));
  const lineById = new Map(
    snapshotLines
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
    const snap = lineById.get(requirement.lineNumber);
    const productId = snap?.productId?.trim();
    const matches: ProductMatch[] = [];
    if (productId) {
      const product = byProductId.get(productId);
      if (product) matches.push(productMatchFromCatalogRow(product));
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

/** Warm-catalog path for GET /matches when convertSuggestionSnapshot is current. */
export function tryHybridCatalogMatchFromSuggestionSnapshot(
  rfq: RfqMatchSnapshotInput
): HybridCatalogMatchResult | null {
  const products = peekActiveCatalogProducts();
  if (!products?.length) return null;
  return hybridCatalogMatchFromSuggestionSnapshot(rfq, products);
}