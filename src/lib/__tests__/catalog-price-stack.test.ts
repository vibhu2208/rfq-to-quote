import { describe, expect, it } from "vitest";
import { catalogPricesFromProduct } from "@/components/catalog-price-stack";
import { productCatalogMrpValue } from "@/lib/product-list-display";

describe("catalogPricesFromProduct", () => {
  it("does not fall back mrp to basePrice (cost)", () => {
    expect(
      catalogPricesFromProduct({
        offerPrice: 1100,
        basePrice: 750,
        mrp: null,
      })
    ).toEqual({
      lastPrice: null,
      offerPrice: 1100,
      mrp: null,
    });
  });

  it("drops legacy mrp values that equal catalog cost (CCTV dome case)", () => {
    expect(
      catalogPricesFromProduct({
        offerPrice: 1100,
        basePrice: 750,
        mrp: 750,
      })
    ).toEqual({
      lastPrice: null,
      offerPrice: 1100,
      mrp: null,
    });
    expect(productCatalogMrpValue(750, { rejectIfEqualsCost: 750 })).toBeNull();
    expect(productCatalogMrpValue(1500, { rejectIfEqualsCost: 750 })).toBe(1500);
  });
});