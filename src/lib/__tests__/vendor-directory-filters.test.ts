import { describe, expect, it } from "vitest";
import { vendorDirectoryFilters } from "@/lib/vendor-directory-filters";
import {
  vendorHasCategoryMappingWhere,
  vendorHasMeaningfulPocWhere,
} from "@/lib/vendor-meaningful-contact";

describe("vendor directory filters", () => {
  it("adds mapped and missing-POC constraints only when asked", () => {
    expect(vendorDirectoryFilters({ mapped: null, poc: null })).toEqual([]);
    expect(vendorDirectoryFilters({ mapped: "yes", poc: "no" })).toEqual([
      vendorHasCategoryMappingWhere(),
      { NOT: vendorHasMeaningfulPocWhere() },
    ]);
    expect(vendorDirectoryFilters({ mapped: "no", poc: "yes" })).toEqual([
      { NOT: vendorHasCategoryMappingWhere() },
      vendorHasMeaningfulPocWhere(),
    ]);
  });
});