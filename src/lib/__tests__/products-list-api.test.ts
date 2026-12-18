import { describe, expect, it } from "vitest";
import {
  mergeSavedProductIntoList,
  productCatalogListSelect,
} from "@/lib/products-list-api";

describe("productCatalogListSelect", () => {
  it("includes fields required for edit modal initialization", () => {
    expect(productCatalogListSelect.description).toBe(true);
    expect(productCatalogListSelect.basePrice).toBe(true);
    expect(productCatalogListSelect.productType).toBe(true);
  });
});

describe("mergeSavedProductIntoList", () => {
  it("replaces the matching row with saved values", () => {
    const items = [
      { id: "a", name: "Old", offerPrice: 10 },
      { id: "b", name: "Other", offerPrice: 20 },
    ];
    const saved = { id: "a", name: "New", offerPrice: 99, description: "Updated" };
    expect(mergeSavedProductIntoList(items, saved)).toEqual([
      { id: "a", name: "New", offerPrice: 99, description: "Updated" },
      { id: "b", name: "Other", offerPrice: 20 },
    ]);
  });

  it("returns the same array reference when id is missing", () => {
    const items = [{ id: "a", name: "Old" }];
    const saved = { id: "missing", name: "New" };
    expect(mergeSavedProductIntoList(items, saved)).toBe(items);
  });
});