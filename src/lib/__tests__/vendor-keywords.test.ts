import { describe, expect, it } from "vitest";
import { scoreVendorCategoryForItem } from "@/lib/vendor-match";
import {
  extractVendorKeywordsFromName,
  filterVendorKeywords,
} from "@/lib/vendor-keywords";

describe("vendor keyword stopword filtering", () => {
  it("strips generic company tokens from raw lists", () => {
    expect(
      filterVendorKeywords(["3a", "exports", "it", "div", "pvt", "ltd"])
    ).toEqual([]);
    expect(filterVendorKeywords(["acme", "exports", "traders"])).toEqual([
      "acme",
    ]);
  });

  it("keeps short technical allowlist tokens", () => {
    expect(filterVendorKeywords(["ip", "camera", "hd", "mi"])).toEqual([
      "ip",
      "camera",
      "hd",
    ]);
  });

  it("derives keywords from company names without noise", () => {
    expect(extractVendorKeywordsFromName("3A Exports (IT Div.)")).toEqual([]);
    expect(
      extractVendorKeywordsFromName("Acme Traders Pvt. Ltd.")
    ).toEqual(["acme"]);
  });

  it("does not let stored noisy keywords match unrelated RFQ lines", () => {
    const scored = scoreVendorCategoryForItem({
      vendorCategory: {
        id: "v-export",
        category: "Misc",
        subcategory: "",
        keywords: ["3a", "exports", "it", "div"],
      },
      itemCategory: "NETWORKING",
      rfqCategory: "NETWORKING",
      rfqKeywords: ["cat6", "patch", "cable", "network", "switch"],
    });
    expect(scored).toBeNull();
  });

  it("still matches when a distinctive keyword remains after filtering", () => {
    const scored = scoreVendorCategoryForItem({
      vendorCategory: {
        id: "v-brand",
        category: "Misc",
        subcategory: "",
        keywords: ["viewsonic", "technologies", "india"],
      },
      itemCategory: "INTERACTIVE PANELS",
      rfqCategory: "INTERACTIVE PANELS",
      rfqKeywords: ["interactive", "front", "panel", "viewsonic", "ifp"],
    });
    expect(scored).not.toBeNull();
    expect(scored?.matchedKeywords).toContain("viewsonic");
  });
});