import { describe, expect, it } from "vitest";
import {
  confirmedLineNumbers,
  isConfirmedLineSelection,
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
});