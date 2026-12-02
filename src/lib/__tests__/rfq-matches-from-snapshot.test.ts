import type { Product } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { buildConvertSuggestionSnapshot } from "@/lib/convert-quote-suggestion-snapshot";
import {
  convertSuggestionSnapshotCoversRfqLines,
  hybridCatalogMatchFromSuggestionSnapshot,
} from "@/lib/rfq-matches-from-snapshot";
import { HIGH_CONFIDENCE_MATCH_SCORE } from "@/lib/rfq-workspace";

describe("rfq matches from convert suggestion snapshot", () => {
  const updatedAt = new Date("2026-12-02T10:00:00.000Z");
  const parsedSpecs = {
    items: [
      { lineNumber: 1, description: "9U rack", quantity: 1, unit: "pcs" },
      { lineNumber: 2, description: "2MP cam", quantity: 2, unit: "pcs" },
    ],
  };

  const products = [
    {
      id: "rack-9u",
      code: "R9",
      name: "9U Rack",
      description: "Wall mount",
      unit: "pcs",
      offerPrice: 3200,
      lastPrice: 3200,
      basePrice: 2200,
      taxRate: 18,
      brand: null,
      category: "NETWORKING",
      modelNo: null,
    },
    {
      id: "cam-2mp",
      code: "CAM2",
      name: "2MP Dome",
      description: "",
      unit: "pcs",
      offerPrice: 1100,
      lastPrice: 1100,
      basePrice: 800,
      taxRate: 18,
      brand: null,
      category: "CCTV",
      modelNo: null,
    },
  ] as unknown as Product[];

  it("rebuilds itemMatches from a current v1 snapshot", () => {
    const snapshot = buildConvertSuggestionSnapshot(updatedAt, [
      {
        productId: "rack-9u",
        rfqLineId: 1,
        qty: 1,
        unitPrice: 3200,
        aliasName: "9U rack",
        unit: "pcs",
      },
      {
        productId: "cam-2mp",
        rfqLineId: 2,
        qty: 2,
        unitPrice: 1100,
        aliasName: "2MP cam",
        unit: "pcs",
      },
    ]);

    expect(
      convertSuggestionSnapshotCoversRfqLines({ parsedSpecs, rawText: "" }, snapshot.lines)
    ).toBe(true);

    const hybrid = hybridCatalogMatchFromSuggestionSnapshot(
      {
        updatedAt,
        parsedCategory: "NETWORKING",
        parsedSpecs,
        subject: "Rack + cams",
        rawText: "",
        convertSuggestionSnapshot: snapshot,
      },
      products
    );
    expect(hybrid).not.toBeNull();
    expect(hybrid!.itemMatches).toHaveLength(2);
    expect(hybrid!.itemMatches[0].matches[0].product.id).toBe("rack-9u");
    expect(hybrid!.itemMatches[0].matches[0].score).toBe(HIGH_CONFIDENCE_MATCH_SCORE);
    expect(hybrid!.itemMatches[1].matches[0].product.id).toBe("cam-2mp");
    expect(hybrid!.reranked).toBe(false);
    expect(hybrid!.aiEligible).toBe(false);
  });

  it("rejects snapshot when RFQ lines changed", () => {
    const snapshot = buildConvertSuggestionSnapshot(updatedAt, [
      { productId: "rack-9u", rfqLineId: 1, qty: 1, unitPrice: 3200 },
    ]);
    expect(
      convertSuggestionSnapshotCoversRfqLines({ parsedSpecs, rawText: "" }, snapshot.lines)
    ).toBe(false);
  });
});