import { describe, expect, it } from "vitest";
import {
  resolveRfqWorkspaceRequirements,
  rfqRequestedProductsCardCopy,
} from "@/lib/rfq-requested-products-display";

describe("resolveRfqWorkspaceRequirements", () => {
  it("prefers workspace state over parser fallback", () => {
    const workspace = [
      {
        lineNumber: 1,
        description: "Added manually",
        quantity: 1,
        unit: "pcs",
      },
    ];
    const resolved = resolveRfqWorkspaceRequirements(workspace, { items: [] }, "ignored");
    expect(resolved).toEqual(workspace);
  });
});

describe("rfqRequestedProductsCardCopy", () => {
  it("shows line count when workspace requirements exist", () => {
    const copy = rfqRequestedProductsCardCopy({
      workspaceRequirements: [
        { lineNumber: 1, description: "Monitor 27in", quantity: 2, unit: "pcs" },
      ],
      parsedSpecs: null,
      rawText: "",
      catalogMatchCount: 4,
    });
    expect(copy.headline).toBe("1 line");
    expect(copy.detailsDisabled).toBe(false);
  });

  it("KAN-261: explains catalog-only RFQs without parsed lines", () => {
    const copy = rfqRequestedProductsCardCopy({
      workspaceRequirements: [],
      parsedSpecs: null,
      rawText: "Please quote asap",
      catalogMatchCount: 4,
    });
    expect(copy.headline).toBe("No parsed lines");
    expect(copy.detail).toContain("4 catalog matches");
    expect(copy.detailsDisabled).toBe(false);
  });

  it("shows None yet when there are no lines or catalog matches", () => {
    const copy = rfqRequestedProductsCardCopy({
      workspaceRequirements: [],
      parsedSpecs: null,
      rawText: "",
      catalogMatchCount: 0,
    });
    expect(copy.headline).toBe("None yet");
    expect(copy.detailsDisabled).toBe(true);
  });
});