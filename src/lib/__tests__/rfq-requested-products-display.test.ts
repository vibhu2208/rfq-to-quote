import { describe, expect, it } from "vitest";
import {
  formatHeuristicParseLineCountSummary,
  reconcileHeuristicParseSummary,
  resolveRfqWorkspaceRequirements,
  rfqRequestedProductsCardCopy,
  rfqRequestedProductsModalEmptyBody,
  rfqRequestedProductsModalSubtitle,
} from "@/lib/rfq-requested-products-display";

const catalogOnlyInput = {
  workspaceRequirements: [] as const,
  parsedSpecs: null,
  rawText: "Please quote asap",
  catalogMatchCount: 4,
};

const emptyInput = {
  workspaceRequirements: [] as const,
  parsedSpecs: null,
  rawText: "",
  catalogMatchCount: 0,
};

describe("reconcileHeuristicParseSummary", () => {
  it("leaves non-heuristic summaries unchanged", () => {
    expect(
      reconcileHeuristicParseSummary("AI extracted networking gear.", 3)
    ).toBe("AI extracted networking gear.");
  });

  it("KAN-243: fixes stale plural heuristic counts for display", () => {
    expect(
      reconcileHeuristicParseSummary(
        "Heuristic parse found 4 lines from the message text.",
        3
      )
    ).toBe("Heuristic parse found 3 lines from the message text.");
  });

  it("fixes stale singular heuristic counts", () => {
    expect(
      reconcileHeuristicParseSummary(
        "Heuristic parse found 2 lines from the message text.",
        1
      )
    ).toBe(formatHeuristicParseLineCountSummary(1));
  });

  it("does not rewrite when count already matches", () => {
    const summary = "Heuristic parse found 3 lines from the message text.";
    expect(reconcileHeuristicParseSummary(summary, 3)).toBe(summary);
  });
});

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

describe("rfqRequestedProductsModalSubtitle", () => {
  it("shows line count when requirements exist", () => {
    expect(
      rfqRequestedProductsModalSubtitle({
        workspaceRequirements: [
          { lineNumber: 1, description: "Monitor", quantity: 1, unit: "pcs" },
        ],
        parsedSpecs: null,
        rawText: "",
        catalogMatchCount: 0,
      })
    ).toBe("1 line extracted from this RFQ");
  });

  it("KAN-261: mentions catalog matches when there are no parsed lines", () => {
    expect(rfqRequestedProductsModalSubtitle(catalogOnlyInput)).toBe(
      "No parsed lines · 4 catalog matches"
    );
    expect(
      rfqRequestedProductsModalSubtitle({
        ...catalogOnlyInput,
        catalogMatchCount: 1,
      })
    ).toBe("No parsed lines · 1 catalog match");
  });

  it("shows zero lines when there are no lines or catalog matches", () => {
    expect(rfqRequestedProductsModalSubtitle(emptyInput)).toBe(
      "0 lines extracted from this RFQ"
    );
  });
});

describe("rfqRequestedProductsModalEmptyBody", () => {
  it("guides catalog-only RFQs", () => {
    const body = rfqRequestedProductsModalEmptyBody(catalogOnlyInput);
    expect(body).toContain("No parsed lines yet");
    expect(body).toContain("4 catalog matches are available below");
    expect(body).toContain("pick from catalog matches");
  });

  it("uses singular grammar for one catalog match", () => {
    const body = rfqRequestedProductsModalEmptyBody({
      ...catalogOnlyInput,
      catalogMatchCount: 1,
    });
    expect(body).toContain("1 catalog match is available below");
  });

  it("keeps legacy copy when there are no lines or catalog matches", () => {
    expect(rfqRequestedProductsModalEmptyBody(emptyInput)).toBe(
      "No requested products yet. Re-parse the RFQ to extract line items."
    );
  });
});