import { describe, expect, it } from "vitest";
import {
  catalogProductHasListPrice,
  resolveGlobalCatalogPickTargetLine,
  rfqLineHasPricedCatalogPick,
} from "@/lib/rfq-workspace-catalog-pick";

describe("resolveGlobalCatalogPickTargetLine", () => {
  it("returns null for multiple lines so global search adds a new line", () => {
    expect(
      resolveGlobalCatalogPickTargetLine([
        { lineNumber: 1 },
        { lineNumber: 2 },
      ])
    ).toBeNull();
  });

  it("returns the sole line when only one requirement exists", () => {
    expect(resolveGlobalCatalogPickTargetLine([{ lineNumber: 1 }])).toBe(1);
  });
});

describe("rfqLineHasPricedCatalogPick", () => {
  it("detects an existing priced selection", () => {
    expect(
      rfqLineHasPricedCatalogPick({
        lineNumber: 1,
        lineSelection: { 1: "prod-a" },
        pricedProductIds: new Set(["prod-a"]),
      })
    ).toBe(true);
  });
});

describe("catalogProductHasListPrice", () => {
  it("treats zero offer as no list price", () => {
    expect(
      catalogProductHasListPrice({
        id: "p1",
        code: "x",
        name: "Cable",
        description: "",
        unit: "pcs",
        offerPrice: 0,
        taxRate: 18,
      })
    ).toBe(false);
  });
});