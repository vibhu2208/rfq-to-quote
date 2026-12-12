import { describe, expect, it } from "vitest";
import {
  productsListEmptyStateMessage,
  productsListFiltersActive,
  productsListRangeSummary,
} from "@/lib/products-list-empty";

describe("productsListFiltersActive", () => {
  it("is true when search or active filter is narrowed", () => {
    expect(productsListFiltersActive("zzz", "all")).toBe(true);
    expect(productsListFiltersActive("", "true")).toBe(true);
    expect(productsListFiltersActive("", "all")).toBe(false);
  });
});

describe("productsListRangeSummary", () => {
  it('shows "0 products" when total is zero', () => {
    expect(
      productsListRangeSummary({
        total: 0,
        from: 0,
        to: 0,
        pending: false,
        hasRowSlice: false,
      })
    ).toBe("0 products");
  });

  it("shows range when rows exist", () => {
    expect(
      productsListRangeSummary({
        total: 120,
        from: 1,
        to: 50,
        pending: false,
        hasRowSlice: true,
      })
    ).toBe("1–50 of 120");
  });
});

describe("productsListEmptyStateMessage", () => {
  it("differentiates filtered vs unfiltered empty tables", () => {
    expect(productsListEmptyStateMessage(true)).toBe("No matching products");
    expect(productsListEmptyStateMessage(false)).toBe("No products found");
  });
});