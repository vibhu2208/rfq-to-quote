import { describe, expect, it } from "vitest";
import {
  vendorsListEmptyStateMessage,
  vendorsListFiltersActive,
  vendorsListRangeSummary,
} from "@/lib/vendors-list-empty";

describe("vendorsListFiltersActive", () => {
  it("is true when search or status filter is narrowed", () => {
    expect(vendorsListFiltersActive("zzz", "all")).toBe(true);
    expect(vendorsListFiltersActive("", "true")).toBe(true);
    expect(vendorsListFiltersActive("", "all")).toBe(false);
  });
});

describe("vendorsListRangeSummary", () => {
  it('shows "0 vendors" when total is zero', () => {
    expect(
      vendorsListRangeSummary({ total: 0, from: 0, to: 0, pending: false })
    ).toBe("0 vendors");
  });
});

describe("vendorsListEmptyStateMessage", () => {
  it("differentiates filtered vs unfiltered empty tables", () => {
    expect(vendorsListEmptyStateMessage(true)).toBe("No matching vendors");
    expect(vendorsListEmptyStateMessage(false)).toBe("No vendors found");
  });
});