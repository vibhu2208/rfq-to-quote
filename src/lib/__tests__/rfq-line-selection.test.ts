import { describe, expect, it } from "vitest";
import {
  confirmedLineNumbers,
  isConfirmedLineSelection,
  legacyLineSelectionConflicts,
  mergeSelectionSourceWithSaved,
} from "@/lib/rfq-line-selection";

describe("rfq-line-selection", () => {
  it("treats legacy lineSelection without source as confirmed", () => {
    expect(
      isConfirmedLineSelection(3, undefined, true)
    ).toBe(true);
    expect(confirmedLineNumbers({ "3": "147712" }, undefined)).toEqual(
      new Set([3])
    );
  });

  it("allows refresh to replace auto lines only", () => {
    expect(
      isConfirmedLineSelection(2, { "2": "auto" }, true)
    ).toBe(false);
    expect(
      confirmedLineNumbers(
        { "1": "a", "2": "b" },
        { "1": "manual", "2": "auto" }
      )
    ).toEqual(new Set([1]));
  });

  it("does not infer manual for legacy rows missing selectionSource", () => {
    expect(
      mergeSelectionSourceWithSaved({ "1": "x", "2": "y" }, { "2": "auto" })
    ).toEqual({ "2": "auto" });
  });

  it("downgrades legacy picks that conflict with current requirement sizing", () => {
    expect(
      legacyLineSelectionConflicts({
        lineNumber: 1,
        requirementText: '24" monitor',
        productId: "155139",
        productName: 'DELL 22" MONITOR',
        productDescription: "22 inch monitor",
        visibleInSuggestions: false,
        hasCatalogMatches: true,
      })
    ).toBe(true);
    const confirmed = confirmedLineNumbers(
      { "1": "155139" },
      undefined,
      [
        {
          lineNumber: 1,
          requirementText: '24" monitor',
          productId: "155139",
          productName: 'DELL 22" MONITOR',
          productDescription: "22 inch monitor",
          visibleInSuggestions: false,
          hasCatalogMatches: true,
        },
      ]
    );
    expect(confirmed.has(1)).toBe(false);
  });
});