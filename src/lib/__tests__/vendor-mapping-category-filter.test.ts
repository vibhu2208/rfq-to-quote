import { describe, expect, it } from "vitest";
import { shouldShowVendorMappingCategoryDetail } from "@/lib/vendor-mapping-category-filter";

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