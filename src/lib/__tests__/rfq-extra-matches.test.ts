import { describe, expect, it } from "vitest";
import {
  combinedLineMatches,
  filterPersistedLineExtras,
  pruneManualExtrasAfterLineUnselect,
} from "@/lib/rfq-extra-matches";

describe("pruneManualExtrasAfterLineUnselect", () => {
  it("removes a manual-only extra when the user clears selection", () => {
    const extrasByLine = {
      3: [
        {
          product: { id: "prod-x" },
          matchedTokens: ["picked"],
        },
      ],
    };
    const next = pruneManualExtrasAfterLineUnselect({
      lineNumber: 3,
      productId: "prod-x",
      extrasByLine,
      suggestedProductIds: new Set(),
    });
    expect(next[3]).toBeUndefined();
  });

  it("keeps manual extras that are still auto-suggested", () => {
    const row = {
      product: { id: "prod-x" },
      matchedTokens: ["picked"],
    };
    const next = pruneManualExtrasAfterLineUnselect({
      lineNumber: 3,
      productId: "prod-x",
      extrasByLine: { 3: [row] },
      suggestedProductIds: new Set(["prod-x"]),
    });
    expect(next[3]).toEqual([row]);
  });
});

describe("filterPersistedLineExtras", () => {
  it("drops stale saved line extras with no selection or suggestion", () => {
    const filtered = filterPersistedLineExtras({
      lineSelection: {},
      suggestedIdsByLine: { 3: new Set() },
      extras: [{ lineNumber: 3, product: { id: "prod-x" } }],
    });
    expect(filtered).toEqual([]);
  });
});

describe("combinedLineMatches", () => {
  it("dedupes extras ahead of suggestions", () => {
    const combined = combinedLineMatches({
      lineNumber: 1,
      extras: [{ product: { id: "a" } }],
      suggestions: [{ product: { id: "a" } }, { product: { id: "b" } }],
    });
    expect(combined.map((row) => row.product.id)).toEqual(["a", "b"]);
  });
});