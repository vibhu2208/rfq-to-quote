import { describe, expect, it } from "vitest";
import {
  filterVendorMappingCategories,
  resolveVendorMappingFallbackCategory,
  shouldShowVendorMappingCategoryDetail,
  vendorMappingCategoryPanelEmptyState,
} from "@/lib/vendor-mapping-category-filter";

const categories = [{ category: "ACCESSORIES" }, { category: "CABLE" }];

describe("shouldShowVendorMappingCategoryDetail", () => {
  it("shows details when no category filter is active", () => {
    expect(
      shouldShowVendorMappingCategoryDetail(
        categories,
        "ACCESSORIES",
        "",
        "all"
      )
    ).toBe(true);
  });

  it("hides stale details when the text filter matches nothing", () => {
    expect(
      shouldShowVendorMappingCategoryDetail(
        [],
        "ACCESSORIES",
        "zzz-no-match",
        "all"
      )
    ).toBe(false);
  });

  it("hides details when the selection is excluded by the active filter", () => {
    expect(
      shouldShowVendorMappingCategoryDetail(
        [{ category: "CABLE" }],
        "ACCESSORIES",
        "",
        "unmapped"
      )
    ).toBe(false);
  });
});

describe("filterVendorMappingCategories", () => {
  const taxonomy = [
    {
      category: "ACCESSORIES",
      vendorCount: 3,
      subcategories: [{ subcategory: "Mounts", vendorCount: 1 }],
    },
    {
      category: "CCTV",
      vendorCount: 9,
      subcategories: [{ subcategory: "DVR", vendorCount: 2 }],
    },
  ];

  it("matches category text search case-insensitively", () => {
    expect(
      filterVendorMappingCategories(taxonomy, "cctv", "all").map(
        (row) => row.category
      )
    ).toEqual(["CCTV"]);
  });
});

describe("resolveVendorMappingFallbackCategory", () => {
  it("returns the first filtered category when the selection is excluded", () => {
    expect(
      resolveVendorMappingFallbackCategory(
        [{ category: "CCTV" }],
        "ACCESSORIES",
        "cctv",
        "all"
      )
    ).toBe("CCTV");
  });

  it("returns null when the selection is still visible", () => {
    expect(
      resolveVendorMappingFallbackCategory(
        [{ category: "CCTV" }],
        "CCTV",
        "cctv",
        "all"
      )
    ).toBeNull();
  });

  it("returns null when no filter is active", () => {
    expect(
      resolveVendorMappingFallbackCategory(
        [{ category: "CABLE" }],
        "ACCESSORIES",
        "",
        "all"
      )
    ).toBeNull();
  });
});

describe("vendorMappingCategoryPanelEmptyState", () => {
  it("returns no-matches when the filter excludes every category", () => {
    expect(
      vendorMappingCategoryPanelEmptyState(
        [],
        "ACCESSORIES",
        "zzz",
        "all"
      )
    ).toBe("no-matches");
  });

  it("returns select-from-list when matches exist but selection is stale", () => {
    expect(
      vendorMappingCategoryPanelEmptyState(
        [{ category: "CCTV" }],
        "ACCESSORIES",
        "cctv",
        "all"
      )
    ).toBe("select-from-list");
  });

  it("returns null when details should show", () => {
    expect(
      vendorMappingCategoryPanelEmptyState(
        [{ category: "CCTV" }],
        "CCTV",
        "cctv",
        "all"
      )
    ).toBeNull();
  });
});