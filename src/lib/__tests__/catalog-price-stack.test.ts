import { describe, expect, it } from "vitest";
import { catalogPricesFromProduct } from "@/components/catalog-price-stack";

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
});