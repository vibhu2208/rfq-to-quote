import { describe, expect, it } from "vitest";
import {
  buildConvertSuggestionSnapshot,
  tryConvertLinesFromSuggestionSnapshot,
} from "@/lib/convert-quote-suggestion-snapshot";
import { activeCatalogFingerprint } from "@/lib/active-catalog";
import { CATALOG_MATCH_LOGIC_VERSION } from "@/lib/rfq-workspace-match-cache";

describe("convert suggestion snapshot", () => {
  const updatedAt = new Date("2026-12-02T10:00:00.000Z");

  it("round-trips valid snapshot lines for drawer convert", () => {
    const snapshot = buildConvertSuggestionSnapshot(updatedAt, [
      {
        productId: "p-4500",
        rfqLineId: 1,
        qty: 1,
        unitPrice: 4500,
        aliasName: "DVR",
        unit: "nos",
      },
      {
        productId: "p-1100",
        rfqLineId: 2,
        qty: 2,
        unitPrice: 1100,
      },
    ]);
    expect(snapshot.logicVersion).toBe(CATALOG_MATCH_LOGIC_VERSION);
    expect(snapshot.catalogFingerprint).toBe(activeCatalogFingerprint());

    const lines = tryConvertLinesFromSuggestionSnapshot({
      updatedAt,
      convertSuggestionSnapshot: snapshot,
    });
    expect(lines).toEqual([
      {
        productId: "p-4500",
        rfqLineId: 1,
        qty: 1,
        unitPrice: 4500,
        costPrice: undefined,
        aliasName: "DVR",
        unit: "nos",
      },
      {
        productId: "p-1100",
        rfqLineId: 2,
        qty: 2,
        unitPrice: 1100,
        costPrice: undefined,
        aliasName: undefined,
        unit: undefined,
      },
    ]);
  });

  it("rejects snapshot when rfq updatedAt changed", () => {
    const snapshot = buildConvertSuggestionSnapshot(updatedAt, [
      { productId: "p-1", rfqLineId: 1, qty: 1, unitPrice: 10 },
    ]);
    expect(
      tryConvertLinesFromSuggestionSnapshot({
        updatedAt: new Date("2026-12-02T11:00:00.000Z"),
        convertSuggestionSnapshot: snapshot,
      })
    ).toBeNull();
  });
});