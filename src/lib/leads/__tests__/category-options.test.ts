import { describe, expect, it } from "vitest";
import { collectLeadCategoryOptions } from "@/lib/leads/category-options";

describe("collectLeadCategoryOptions", () => {
  it("extracts category || parsedCategory, trims, skips blank, sorts", () => {
    expect(
      collectLeadCategoryOptions([
        { category: "  CCTV  ", parsedCategory: null },
        { category: null, parsedCategory: "HDD" },
        { category: "", parsedCategory: "   " },
        { category: "Misc", parsedCategory: "ignored" },
      ])
    ).toEqual(["CCTV", "HDD", "Misc"]);
  });

  it("merges server-wide categories, page rows, and active filter without duplicates", () => {
    const pageRows = [
      { category: "CCTV" },
      { category: "HDD" },
      { parsedCategory: "Misc" },
    ];
    const serverWide = ["LAPTOP", "CCTV", "HDD"];
    expect(
      collectLeadCategoryOptions(pageRows, serverWide, "CCTV")
    ).toEqual(["CCTV", "HDD", "LAPTOP", "Misc"]);
  });
});