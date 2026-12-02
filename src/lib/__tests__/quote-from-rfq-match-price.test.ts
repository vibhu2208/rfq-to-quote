import { describe, expect, it } from "vitest";
import { catalogBaseCost, catalogSellPrice } from "@/lib/product-price";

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

function matchLineCostPrice(
  existingCost: number | undefined,
  matchProduct: { basePrice?: unknown }
): number | undefined {
  if (existingCost != null && existingCost > 0) return existingCost;
  const catalogCost = catalogBaseCost(matchProduct);
  return catalogCost > 0 ? catalogCost : undefined;
}

describe("convert-quote match catalog price", () => {
  it("carries hybrid match sell price onto the line before catalog resolve", () => {
    const unit = matchLineUnitPrice(undefined, {
      lastPrice: 850,
      offerPrice: 0,
    });
    expect(unit).toBe(850);
  });

  it("seeds cost from catalog base when no vendor cost (CCTV-DVR-8CH)", () => {
    const cost = matchLineCostPrice(undefined, { basePrice: 3200 });
    expect(cost).toBe(3200);
    const sell = matchLineUnitPrice(undefined, {
      lastPrice: null,
      offerPrice: 4500,
      basePrice: 3200,
    });
    expect(sell).toBe(4500);
  });

  it("does not override an existing vendor cost", () => {
    expect(matchLineCostPrice(2800, { basePrice: 3200 })).toBe(2800);
  });
});