import { describe, expect, it } from "vitest";
import { catalogSellPrice } from "@/lib/product-price";

/** Mirrors autoMatchQuoteLines price carry from hybrid match products. */
function matchLineUnitPrice(
  requirementUnitPrice: number | undefined,
  matchProduct: {
    lastPrice?: number | null;
    offerPrice?: number;
  }
): number | undefined {
  const matchCatalogPrice = catalogSellPrice(matchProduct);
  return requirementUnitPrice != null && requirementUnitPrice > 0
    ? requirementUnitPrice
    : matchCatalogPrice > 0
      ? matchCatalogPrice
      : undefined;
}

describe("convert-quote match catalog price", () => {
  it("carries hybrid match sell price onto the line before catalog resolve", () => {
    const unit = matchLineUnitPrice(undefined, {
      lastPrice: 850,
      offerPrice: 0,
    });
    expect(unit).toBe(850);
  });
});