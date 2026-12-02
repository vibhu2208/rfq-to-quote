import type { Product } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  buildConvertSuggestionSnapshotFromHybrid,
  buildConvertSuggestionSnapshot,
} from "@/lib/convert-quote-suggestion-snapshot";
import {
  convertSuggestionSnapshotCoversRfqLines,
  hybridCatalogMatchFromSuggestionSnapshot,
} from "@/lib/rfq-matches-from-snapshot";
import type { HybridCatalogMatchResult } from "@/lib/hybrid-catalog-match";
import { retrieveCatalogMatchPhase } from "@/lib/hybrid-catalog-match";
import { buildCatalogMatchContext } from "@/lib/product-match";

describe("rfq matches from convert suggestion snapshot", () => {
  const updatedAt = new Date("2026-12-02T10:00:00.000Z");
  const parsedSpecs = {
    items: [
      { lineNumber: 1, description: "9U rack", quantity: 1, unit: "pcs" },
      {
        lineNumber: 2,
        description: "2MP Dome Camera",
        quantity: 2,
        unit: "pcs",
      },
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
    {
      id: "cam-ptz",
      code: "CCTV-CAM-PTZ",
      name: "2MP PTZ",
      description: "",
      unit: "pcs",
      offerPrice: 2400,
      lastPrice: 2400,
      basePrice: 1800,
      taxRate: 18,
      brand: null,
      category: "CCTV",
      modelNo: null,
    },
  ] as unknown as Product[];

  function hybridFromCatalog(): HybridCatalogMatchResult {
    const phase = retrieveCatalogMatchPhase(
      products,
      {
        parsedCategory: "NETWORKING",
        parsedSpecs,
        subject: "Rack + cams",
        rawText: "",
      },
      buildCatalogMatchContext(products)
    );
    return {
      keywords: phase.keywords,
      requirements: phase.requirements,
      itemMatches: phase.retrieved,
      matches: phase.retrieved.flatMap((row) => row.matches),
      reranked: false,
      aiEligible: phase.aiEligible,
    };
  }

  it("rebuilds itemMatches with the same per-line alternatives as hybrid", () => {
    const hybrid = hybridFromCatalog();
    const line2 = hybrid.itemMatches.find((row) => row.requirement.lineNumber === 2);
    line2!.matches = [
      ...line2!.matches,
      {
        score: 72,
        matchedTokens: ["ptz"],
        product: {
          id: "cam-ptz",
          code: "CCTV-CAM-PTZ",
          name: "2MP PTZ",
          description: "",
          unit: "pcs",
          offerPrice: 2400,
          lastPrice: 2400,
          taxRate: 18,
        },
      },
    ];

    const snapshot = buildConvertSuggestionSnapshotFromHybrid(
      { updatedAt, parsedSpecs, subject: "Rack + cams", rawText: "" },
      hybrid
    );

    expect(
      convertSuggestionSnapshotCoversRfqLines({ parsedSpecs, rawText: "" }, snapshot.lines)
    ).toBe(true);

    const fromSnapshot = hybridCatalogMatchFromSuggestionSnapshot(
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
    expect(fromSnapshot).not.toBeNull();

    for (const hybridRow of hybrid.itemMatches) {
      const snapRow = fromSnapshot!.itemMatches.find(
        (row) => row.requirement.lineNumber === hybridRow.requirement.lineNumber
      );
      expect(snapRow).toBeDefined();
      expect(snapRow!.matches.map((m) => m.product.id)).toEqual(
        hybridRow.matches.map((m) => m.product.id)
      );
      expect(snapRow!.matches.map((m) => m.score)).toEqual(
        hybridRow.matches.map((m) => m.score)
      );
    }
  });

  it("returns null without lineAlternatives (legacy snapshot falls back to hybrid)", () => {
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
        aliasName: "2MP Dome Camera",
        unit: "pcs",
      },
    ]);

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
    expect(hybrid).toBeNull();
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