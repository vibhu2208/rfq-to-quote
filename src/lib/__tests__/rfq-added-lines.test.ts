import { describe, expect, it } from "vitest";
import {
  asAddedLinesFromSelections,
  savedSelectionsIncludeAddedLines,
} from "@/lib/rfq-added-lines";
import { buildRfqProductSelectionsPayload } from "@/lib/rfq-product-selections-payload";
import { mergeAddedRequirementLines } from "@/lib/rfq-workspace";

describe("asAddedLinesFromSelections", () => {
  it("drops empty descriptions and normalizes quantity/unit", () => {
    expect(
      asAddedLinesFromSelections([
        { lineNumber: 2, description: "  HDMI cable  ", quantity: 0, unit: "" },
        { lineNumber: 3, description: "   ", quantity: 1, unit: "pcs" },
      ])
    ).toEqual([
      {
        lineNumber: 2,
        description: "HDMI cable",
        quantity: 1,
        unit: "pcs",
      },
    ]);
  });
});

describe("savedSelectionsIncludeAddedLines", () => {
  it("is true when addedLines hydrate back into requirements", () => {
    const added = asAddedLinesFromSelections([
      { lineNumber: 5, description: "Parser missed me", quantity: 2, unit: "nos" },
    ]);
    expect(savedSelectionsIncludeAddedLines({ addedLines: added })).toBe(true);
    const merged = mergeAddedRequirementLines<
      { lineNumber: number; requirement: (typeof added)[number]; keywords: string[]; matches: [] }
    >([], [], added);
    expect(merged.requirements).toHaveLength(1);
    expect(merged.items[0]?.lineNumber).toBe(5);
  });
});

describe("buildRfqProductSelectionsPayload addedLines", () => {
  it("serializes manual lines for PATCH", () => {
    const payload = buildRfqProductSelectionsPayload({
      lineSelection: {},
      selectionSource: {},
      lineVendorSelection: {},
      selectedIds: new Set(),
      extraMatchesByLine: {},
      matches: [],
      addedLines: [
        {
          lineNumber: 9,
          description: "Custom line",
          quantity: 3,
          unit: "pcs",
        },
      ],
    });
    expect(payload.addedLines).toEqual([
      {
        lineNumber: 9,
        description: "Custom line",
        quantity: 3,
        unit: "pcs",
      },
    ]);
  });
});