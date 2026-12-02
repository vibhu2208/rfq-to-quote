import type { RequirementMatch } from "@/lib/product-match";
import type { ProductMatch } from "@/lib/product-match";
import {
  buildConvertLineSelectionFromMatches,
  pickConvertCatalogMatch,
  pickOverallConvertMatch,
  parseStoredProductSelections,
} from "@/lib/convert-quote-auto-bind";
import { catalogBaseCost, catalogSellPrice } from "@/lib/product-price";
import type { QuoteFromRfqLine } from "@/lib/quote-from-rfq";
import type { CatalogStockLookup } from "@/lib/rfq-workspace";

export function collectStockProductIdsFromItemMatches(
  itemMatches: RequirementMatch[],
  maxPerLine = 12
): string[] {
  return [
    ...new Set(
      itemMatches.flatMap((item) =>
        item.matches.slice(0, maxPerLine).map((match) => match.product.id)
      )
    ),
  ];
}

/** Mirror RFQ workspace + drawer convert binding from hybrid match rows. */
export function buildAutoMatchQuoteLinesFromHybrid(
  itemMatches: RequirementMatch[],
  overall: ProductMatch[],
  opts: {
    productSelections?: unknown;
    stockLookup?: CatalogStockLookup;
    onlyLineIds?: number[];
    subject?: string;
    parsedSpecs?: unknown;
  }
): QuoteFromRfqLine[] {
  const storedSelections = parseStoredProductSelections(opts.productSelections);
  const lineSelection = buildConvertLineSelectionFromMatches(
    itemMatches,
    storedSelections,
    opts.stockLookup
  );

  const lines: QuoteFromRfqLine[] = [];
  const used = new Set<string>();
  const onlyLines = opts.onlyLineIds?.length ? new Set(opts.onlyLineIds) : null;

  for (const item of itemMatches) {
    if (onlyLines && !onlyLines.has(item.requirement.lineNumber)) continue;
    const qty = item.requirement.quantity > 0 ? item.requirement.quantity : 1;
    const aliasName = item.requirement.description;
    const unit = item.requirement.unit;
    const unitPrice =
      item.requirement.unitPrice != null && item.requirement.unitPrice > 0
        ? item.requirement.unitPrice
        : undefined;

    const candidates = item.matches.filter((match) => !used.has(match.product.id));
    const bindable = pickConvertCatalogMatch(
      { ...item, matches: candidates },
      lineSelection,
      opts.stockLookup
    );

    if (bindable) {
      used.add(bindable.product.id);
      const matchProduct = bindable.product as {
        id: string;
        lastPrice?: number | null;
        offerPrice?: number;
        mrp?: unknown;
        basePrice?: unknown;
      };
      const matchCatalogPrice = catalogSellPrice(matchProduct);
      const matchCatalogCost = catalogBaseCost(matchProduct);
      lines.push({
        productId: bindable.product.id,
        qty,
        aliasName,
        unit,
        unitPrice:
          unitPrice != null && unitPrice > 0
            ? unitPrice
            : matchCatalogPrice > 0
              ? matchCatalogPrice
              : undefined,
        costPrice: matchCatalogCost > 0 ? matchCatalogCost : undefined,
        rfqLineId: item.requirement.lineNumber,
      });
      continue;
    }

    const top = item.matches[0];
    lines.push({
      productId: null,
      qty,
      aliasName,
      unit,
      unitPrice,
      rfqLineId: item.requirement.lineNumber,
      matchWeak: Boolean(top),
    });
  }

  if (lines.length === 0 && overall.length > 0) {
    const fallback = pickOverallConvertMatch(
      overall,
      opts.subject || "",
      opts.stockLookup
    );
    if (fallback) {
      const specs = opts.parsedSpecs as Record<string, unknown> | null;
      const defaultQty =
        typeof specs?.quantity === "number" && specs.quantity > 0 ? specs.quantity : 1;
      const fallbackProduct = fallback.product as { basePrice?: unknown };
      const fallbackCost = catalogBaseCost(fallbackProduct);
      lines.push({
        productId: fallback.product.id,
        qty: defaultQty,
        costPrice: fallbackCost > 0 ? fallbackCost : undefined,
      });
    }
  }

  return lines;
}