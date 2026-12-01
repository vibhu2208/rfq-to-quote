import { describe, expect, it } from "vitest";
import { vendorDirectoryFilters } from "@/lib/vendor-directory-filters";

describe("vendor directory filters", () => {
  it("adds mapped and missing-POC constraints only when asked", () => {
    expect(vendorDirectoryFilters({ mapped: null, poc: null })).toEqual([]);
    expect(vendorDirectoryFilters({ mapped: "yes", poc: "no" }).length).toBe(2);
    expect(vendorDirectoryFilters({ mapped: "no", poc: "yes" }).length).toBe(2);
  });

  it("does not use contacts none / categories none (live DB always has rows)", () => {
    const noPoc = vendorDirectoryFilters({ poc: "no" });
    expect(JSON.stringify(noPoc)).not.toContain('"none":{}');
    const unmapped = vendorDirectoryFilters({ mapped: "no" });
    expect(JSON.stringify(unmapped)).not.toContain('"none":{}');
  });
});