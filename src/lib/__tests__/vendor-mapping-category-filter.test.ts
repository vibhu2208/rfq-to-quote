import { describe, expect, it } from "vitest";
import {
  filterVendorMappingCategories,
  resolveEffectiveVendorMappingCategory,
  resolveVendorMappingFallbackCategory,
  shouldShowVendorMappingCategoryDetail,
  vendorMappingCategoryPanelEmptyState,
} from "@/lib/vendor-mapping-category-filter";

const categories = [{ category: "ACCESSORIES" }, { category: "CABLE" }];

describe("resolveEffectiveVendorMappingCategory", () => {
  it("keeps the selection when it is still in the filtered list", () => {
    expect(
      resolveEffectiveVendorMappingCategory(
        [{ category: "CCTV" }, { category: "CABLE" }],
        "CABLE"
      )
    ).toBe("CABLE");
  });

  it("falls back to the first filtered row when the selection is excluded", () => {
    expect(
      resolveEffectiveVendorMappingCategory(
        [{ category: "CCTV" }],
        "ACCESSORIES"
      )
    ).toBe("CCTV");
  });

  it("returns null when the filter matches nothing", () => {
    expect(resolveEffectiveVendorMappingCategory([], "ACCESSORIES")).toBeNull();
  });
});

describe("shouldShowVendorMappingCategoryDetail", () => {
  it("shows details when the filter has matches even if the selection is stale", () => {
    expect(
      shouldShowVendorMappingCategoryDetail(
        [{ category: "CCTV" }],
        "ACCESSORIES"
      )
    ).toBe(true);
  });

  it("shows details when no category filter is active", () => {
    expect(
      shouldShowVendorMappingCategoryDetail(categories, "ACCESSORIES")
    ).toBe(true);
  });

  it("hides details when the text filter matches nothing", () => {
    expect(
      shouldShowVendorMappingCategoryDetail([], "ACCESSORIES")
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
    expect(vendorMappingCategoryPanelEmptyState([])).toBe("no-matches");
  });

  it("returns null when matches exist (detail uses effective selection)", () => {
    expect(
      vendorMappingCategoryPanelEmptyState([{ category: "CCTV" }])
    ).toBeNull();
  });
});