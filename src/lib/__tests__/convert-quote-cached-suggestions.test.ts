import { beforeEach, describe, expect, it, vi } from "vitest";
import { Decimal } from "@prisma/client/runtime/library";
import type { Product } from "@prisma/client";
import { HIGH_CONFIDENCE_MATCH_SCORE } from "@/lib/rfq-workspace";
import {
  invalidateWorkspaceMatchCache,
  setWorkspaceWeightedMatchForTest,
} from "@/lib/rfq-workspace-match-cache";
import { autoMatchQuoteLines } from "@/lib/quote-from-rfq";
import type { RequirementMatch } from "@/lib/product-match";

vi.mock("@/lib/inventory-stock-lookup", () => ({
  loadCatalogStockByProductIds: vi.fn(async () => new Map<string, number>()),
}));

vi.mock("@/lib/accounting/context", () => ({
  getDefaultOrgContext: vi.fn(async () => ({
    organisationId: "org1",
    warehouseId: "wh1",
    legalEntityId: "le1",
    gstRegistrationId: "gst1",
    gstin: "",
    stateCode: "09",
    tradeName: "Test",
    organisationName: "Test",
  })),
}));

vi.mock("@/lib/rfq-workspace-match-cache", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/rfq-workspace-match-cache")>();
  return {
    ...actual,
    getWorkspaceCatalogMatchSkipAi: vi.fn(async () => {
      throw new Error("getWorkspaceCatalogMatchSkipAi should not run on cache hit");
    }),
  };
});

function product(id: string, sell: number): Product {
  return {
    id,
    code: id,
    name: id,
    description: "",
    unit: "nos",
    uqc: "NOS",
    hsnCode: null,
    productType: "GOODS",
    sourceProductId: id,
    modelNo: null,
    partNo: null,
    commCode: null,
    category: "NETWORKING",
    subCategory: null,
    brand: "Syrotech",
    batchNo: null,
    popularCode: null,
    photoPath: null,
    gstTaxName: null,
    mrp: null,
    lastPrice: new Decimal(sell),
    lastPricedAt: null,
    openingStock: new Decimal(0),
    isStockable: true,
    sourceGender: null,
    masterData: {},
    basePrice: new Decimal(sell * 0.7),
    offerPrice: new Decimal(sell),
    taxRate: new Decimal(18),
    taxCategory: "GST18",
    active: true,
    organisationId: "org",
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function itemMatch(line: number, pid: string, sell: number): RequirementMatch {
  const p = product(pid, sell);
  return {
    lineNumber: line,
    requirement: {
      lineNumber: line,
      description: `Line ${line}`,
      quantity: line === 2 ? 2 : 1,
      unit: "nos",
    },
    keywords: [],
    matches: [
      {
        score: HIGH_CONFIDENCE_MATCH_SCORE + 5,
        product: {
          id: p.id,
          name: p.name,
          description: p.description,
          code: p.code,
          unit: p.unit,
          offerPrice: sell,
          lastPrice: sell,
          taxRate: 18,
          matchedTokens: [],
        },
      },
    ],
  };
}

describe("drawer convert cached weighted suggestions", () => {
  const rfqUpdatedAt = new Date("2026-12-02T10:00:00.000Z");
  const rfq = {
    updatedAt: rfqUpdatedAt,
    parsedCategory: "NETWORKING",
    parsedSpecs: {
      items: [
        { lineNumber: 1, description: "Line 1", quantity: 1, unit: "nos" },
        { lineNumber: 2, description: "Line 2", quantity: 2, unit: "nos" },
        { lineNumber: 3, description: "Line 3", quantity: 1, unit: "nos" },
      ],
    },
    subject: "QA RFQ",
    rawText: "",
    productSelections: null,
    convertSuggestionSnapshot: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    invalidateWorkspaceMatchCache("qa-rfq");
    setWorkspaceWeightedMatchForTest("qa-rfq", rfqUpdatedAt, {
      keywords: [],
      requirements: [],
      itemMatches: [
        itemMatch(1, "p-4500", 4500),
        itemMatch(2, "p-1100", 1100),
        itemMatch(3, "p-2100", 2100),
      ],
      matches: [],
      reranked: false,
      aiEligible: false,
    });
  });

  it("reuses in-memory weighted match and matches RFQ-page priced lines", async () => {
    const timings = { catalogLoadMs: 0, stockMs: 0 };
    const lines = await autoMatchQuoteLines("qa-rfq", { rfq, timings });
    expect(lines).toEqual([
      expect.objectContaining({
        rfqLineId: 1,
        productId: "p-4500",
        qty: 1,
        unitPrice: 4500,
      }),
      expect.objectContaining({
        rfqLineId: 2,
        productId: "p-1100",
        qty: 2,
        unitPrice: 1100,
      }),
      expect.objectContaining({
        rfqLineId: 3,
        productId: "p-2100",
        qty: 1,
        unitPrice: 2100,
      }),
    ]);
    expect(timings.catalogLoadMs).toBe(0);
    const { getWorkspaceCatalogMatchSkipAi } = await import(
      "@/lib/rfq-workspace-match-cache"
    );
    expect(getWorkspaceCatalogMatchSkipAi).not.toHaveBeenCalled();
  });
});