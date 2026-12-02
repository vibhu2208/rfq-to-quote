import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Product } from "@prisma/client";
import {
  consumeLastCatalogLoadMs,
  invalidateActiveCatalogCache,
  loadActiveCatalogForMatch,
} from "@/lib/active-catalog";
import { invalidateWorkspaceMatchCache } from "@/lib/rfq-workspace-match-cache";
import { autoMatchQuoteLines } from "@/lib/quote-from-rfq";

const stockFindMany = vi.hoisted(() => vi.fn(async () => []));

const catalogFixtures = vi.hoisted((): Product[] => [
  {
    id: "p-switch",
    code: "SW-24",
    name: "24-port PoE managed switch",
    description: "24-port PoE managed switch layer 2",
    unit: "nos",
    uqc: "NOS",
    hsnCode: null,
    productType: "GOODS",
    sourceProductId: "p-switch",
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
    lastPrice: 4500 as unknown as Product["lastPrice"],
    lastPricedAt: null,
    openingStock: 5 as unknown as Product["openingStock"],
    isStockable: true,
    sourceGender: null,
    masterData: {},
    basePrice: 3200 as unknown as Product["basePrice"],
    offerPrice: 4500 as unknown as Product["offerPrice"],
    taxRate: 18 as unknown as Product["taxRate"],
    taxCategory: "GST18",
    active: true,
    organisationId: "org1",
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: "p-cable",
    code: "CAT6",
    name: "Cat6 patch cable 3m",
    description: "Cat6 ethernet patch cable 3 meter",
    unit: "nos",
    uqc: "NOS",
    hsnCode: null,
    productType: "GOODS",
    sourceProductId: "p-cable",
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
    lastPrice: 210 as unknown as Product["lastPrice"],
    lastPricedAt: null,
    openingStock: 20 as unknown as Product["openingStock"],
    isStockable: true,
    sourceGender: null,
    masterData: {},
    basePrice: 150 as unknown as Product["basePrice"],
    offerPrice: 210 as unknown as Product["offerPrice"],
    taxRate: 18 as unknown as Product["taxRate"],
    taxCategory: "GST18",
    active: true,
    organisationId: "org1",
    createdAt: new Date(),
    updatedAt: new Date(),
  },
]);

vi.mock("@/lib/prisma", () => ({
  prisma: {
    product: {
      aggregate: vi.fn(async () => ({
        _max: { updatedAt: new Date("2026-06-01T00:00:00.000Z") },
        _count: { _all: 2 },
      })),
      findMany: vi.fn(async () => catalogFixtures),
    },
    stockBalance: {
      findMany: (...args: unknown[]) => stockFindMany(...args),
    },
  },
}));

vi.mock("@/lib/accounting/context", () => ({
  getDefaultOrgContext: vi.fn(async () => ({
    organisationId: "org1",
    legalEntityId: "le1",
    gstRegistrationId: "gst1",
    gstin: "GSTIN",
    stateCode: "09",
    tradeName: "Test",
    warehouseId: "wh-default",
    organisationName: "Test Org",
  })),
}));

describe("hybrid drawer convert with warm catalog", () => {
  const rfq = {
    updatedAt: new Date("2026-12-02T12:00:00.000Z"),
    parsedCategory: "NETWORKING",
    parsedSpecs: {
      items: [
        {
          lineNumber: 1,
          description: "24-port PoE managed switch",
          quantity: 1,
          unit: "nos",
        },
        {
          lineNumber: 2,
          description: "Cat6 patch cable 3m",
          quantity: 2,
          unit: "nos",
        },
      ],
    },
    subject: "Networking RFQ",
    rawText: "",
    productSelections: null,
    convertSuggestionSnapshot: null,
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    invalidateActiveCatalogCache();
    invalidateWorkspaceMatchCache("rfq-warm");
    await loadActiveCatalogForMatch();
    consumeLastCatalogLoadMs();
    const { prisma } = await import("@/lib/prisma");
    vi.mocked(prisma.product.findMany).mockClear();
    vi.mocked(prisma.product.aggregate).mockClear();
    stockFindMany.mockClear();
  });

  it("does not reload the full catalog when warm and batches stock into one query", async () => {
    const timings = {
      catalogLoadMs: -1,
      stockMs: 0,
      convertSrc: undefined as string | undefined,
    };
    const lines = await autoMatchQuoteLines("rfq-warm", { rfq, timings });

    expect(lines.length).toBeGreaterThan(0);
    expect(timings.catalogLoadMs).toBeLessThan(1);
    expect(timings.convertSrc).toBe("hybrid");

    const { prisma } = await import("@/lib/prisma");
    expect(vi.mocked(prisma.product.findMany)).not.toHaveBeenCalled();
    expect(vi.mocked(prisma.product.aggregate)).not.toHaveBeenCalled();
    expect(stockFindMany).toHaveBeenCalledTimes(1);
    expect(stockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          warehouseId: "wh-default",
          productId: { in: expect.any(Array) },
        }),
      })
    );
  });
});