import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { activeCatalogFingerprint } from "@/lib/active-catalog";
import { CATALOG_MATCH_LOGIC_VERSION } from "@/lib/rfq-workspace-match-cache";
import {
  buildConvertSuggestionSnapshotFromHybrid,
  type ConvertSuggestionSnapshot,
} from "@/lib/convert-quote-suggestion-snapshot";

const RFQ_ID = "rfq-snapshot-route";
const updatedAt = new Date("2026-12-02T12:00:00.000Z");

const hybridResult = {
  keywords: ["rack"],
  requirements: [],
  itemMatches: [
    {
      lineNumber: 1,
      requirement: {
        lineNumber: 1,
        description: "9U rack",
        quantity: 1,
        unit: "pcs",
      },
      keywords: [],
      matches: [
        {
          score: 95,
          product: {
            id: "rack-9u",
            name: "9U Rack",
            description: "",
            code: "R9",
            unit: "pcs",
            offerPrice: 3200,
            lastPrice: 3200,
            taxRate: 18,
            matchedTokens: [],
          },
        },
      ],
    },
  ],
  matches: [],
  reranked: false,
  aiEligible: false,
};

const {
  findUnique,
  executeRaw,
  getConvertSuggestionSnapshot,
  setConvertSuggestionSnapshot,
  lineCreateMany,
  getWorkspaceCatalogMatchSkipAi,
} = vi.hoisted(() => {
  let convertSuggestionSnapshot: ConvertSuggestionSnapshot | null = null;
  const findUnique = vi.fn();
  const executeRaw = vi.fn(async () => 1);
  const lineCreateMany = vi.fn(async () => ({ count: 1 }));
  const getWorkspaceCatalogMatchSkipAi = vi.fn(async () => {
    throw new Error("matcher should not run when snapshot exists");
  });
  return {
    findUnique,
    executeRaw,
    lineCreateMany,
    getWorkspaceCatalogMatchSkipAi,
    getConvertSuggestionSnapshot: () => convertSuggestionSnapshot,
    setConvertSuggestionSnapshot: (snap: ConvertSuggestionSnapshot | null) => {
      convertSuggestionSnapshot = snap;
    },
  };
});

vi.mock("@/lib/quotes-list-stats-cache", () => ({
  invalidateQuoteListCaches: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: async (fn: () => unknown) => {
      await fn();
    },
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    rfq: {
      findUnique,
      findFirst: vi.fn(async () => ({
        id: "rfq-snapshot-route",
        assignedToUserId: "u1",
        organisationId: "org-1",
      })),
      update: vi.fn(async () => ({})),
    },
    $executeRaw: (...args: unknown[]) => executeRaw(...args),
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => {
      const tx = {
        quote: {
          create: vi.fn(async () => ({
            id: "quote-after-matches",
            quoteNumber: "Q-AFTER-MATCHES",
          })),
        },
        quoteLineItem: { createMany: lineCreateMany },
      };
      return fn(tx);
    }),
  },
}));

vi.mock("@/lib/leads/activity", () => ({
  logLeadActivity: vi.fn(async () => {}),
}));

vi.mock("@/lib/rfq-product-selections-persist", () => ({
  persistRfqProductSelections: vi.fn(async () => {}),
}));

vi.mock("@/lib/quotes", () => ({
  nextQuoteNumber: vi.fn(async () => "Q-AFTER-MATCHES"),
  decimalToNumber: (value: unknown) => Number(value),
}));

vi.mock("@/lib/access/scope", () => ({
  getAccessScope: vi.fn(async () => ({
    userId: "u1",
    organisationId: "org-1",
    canViewAllLeads: true,
    canAssignLeads: true,
  })),
}));

vi.mock("@/lib/api", () => ({
  requireSession: vi.fn(async () => ({
    session: { user: { id: "u1" } },
    error: null,
  })),
}));

vi.mock("@/lib/active-catalog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/active-catalog")>();
  return {
    ...actual,
    catalogWarmReady: Promise.resolve(),
    consumeLastCatalogLoadMs: vi.fn(() => 0),
    ensureActiveCatalogWarm: vi.fn(async () => undefined),
    peekActiveCatalogProducts: vi.fn(() => [
      {
        id: "rack-9u",
        code: "R9",
        name: "9U Rack",
        description: "",
        unit: "pcs",
        offerPrice: { toNumber: () => 3200 },
        lastPrice: { toNumber: () => 3200 },
        basePrice: { toNumber: () => 2200 },
        taxRate: { toNumber: () => 18 },
        brand: null,
        category: null,
        modelNo: null,
      },
    ]),
    resolveCatalogProductsForQuote: vi.fn(async (ids: string[]) =>
      ids.map((id) => ({
        id,
        name: id,
        description: "",
        unit: "pcs",
        offerPrice: { toNumber: () => 3200 },
        lastPrice: { toNumber: () => 3200 },
        basePrice: { toNumber: () => 2200 },
        taxRate: { toNumber: () => 18 },
      }))
    ),
    loadCatalogProductsForMatchSnapshot: vi.fn(async () => [
      {
        id: "rack-9u",
        code: "R9",
        name: "9U Rack",
        description: "",
        unit: "pcs",
        offerPrice: 3200,
        lastPrice: 3200,
        basePrice: 2200,
        taxRate: 18,
        brand: null,
        category: null,
        modelNo: null,
      },
    ]),
  };
});

const { getWorkspaceCatalogMatch } = vi.hoisted(() => ({
  getWorkspaceCatalogMatch: vi.fn(async () => hybridResult),
}));

vi.mock("@/lib/rfq-workspace-match-cache", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/rfq-workspace-match-cache")>();
  return {
    ...actual,
    getWorkspaceCatalogMatch,
    getWorkspaceCatalogMatchSkipAi,
    peekWorkspaceWeightedCatalogMatch: vi.fn(() => null),
    invalidateWorkspaceMatchCache: vi.fn(),
  };
});

const { loadCatalogStockByProductIds } = vi.hoisted(() => ({
  loadCatalogStockByProductIds: vi.fn(async () => new Map<string, number>()),
}));

vi.mock("@/lib/inventory-stock-lookup", () => ({
  loadCatalogStockByProductIds,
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

vi.mock("@/lib/server-timing", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server-timing")>();
  return {
    ...actual,
    withServerTiming: (
      body: unknown,
      parts: Parameters<typeof actual.withServerTiming>[1],
      init?: ResponseInit
    ) => actual.withServerTiming(body, parts, init),
  };
});

describe("GET /api/rfqs/[id]/matches persists convert snapshot (workspace path)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setConvertSuggestionSnapshot(null);
    findUnique.mockImplementation(async () => ({
      id: RFQ_ID,
      updatedAt,
      parsedCategory: "NETWORKING",
      parsedSpecs: {
        items: [{ lineNumber: 1, description: "9U rack", quantity: 1, unit: "pcs" }],
      },
      subject: "Rack RFQ",
      rawText: "9U rack",
      convertSuggestionSnapshot: getConvertSuggestionSnapshot(),
    }));
    executeRaw.mockImplementation(async () => {
      const snapshot = buildConvertSuggestionSnapshotFromHybrid(
        {
          updatedAt,
          parsedSpecs: {
            items: [{ lineNumber: 1, description: "9U rack", quantity: 1, unit: "pcs" }],
          },
          subject: "Rack RFQ",
          rawText: "9U rack",
        },
        hybridResult
      );
      setConvertSuggestionSnapshot(snapshot);
      findUnique.mockImplementation(async () => ({
        id: RFQ_ID,
        updatedAt,
        parsedCategory: "NETWORKING",
        parsedSpecs: {
          items: [{ lineNumber: 1, description: "9U rack", quantity: 1, unit: "pcs" }],
        },
        subject: "Rack RFQ",
        rawText: "9U rack",
        convertSuggestionSnapshot: getConvertSuggestionSnapshot(),
      }));
      return 1;
    });
  });

  function rfqRowForConvert() {
    return {
      id: RFQ_ID,
      updatedAt,
      customerName: "Buyer",
      customerCompany: "Co",
      customerEmail: "",
      customerPhone: "",
      parsedCategory: "NETWORKING",
      parsedSpecs: {
        items: [{ lineNumber: 1, description: "9U rack", quantity: 1, unit: "pcs" }],
      },
      subject: "Rack RFQ",
      rawText: "9U rack",
      productSelections: null,
      convertSuggestionSnapshot: getConvertSuggestionSnapshot(),
      party: null,
    };
  }

  it("matches ?skipAi=1 (x2) persists snapshot then drawer convert uses src=snapshot", async () => {
    const { GET } = await import("@/app/api/rfqs/[id]/matches/route");
    const url = `http://localhost/api/rfqs/${RFQ_ID}/matches?skipAi=1`;

    const first = await GET(new NextRequest(url), {
      params: Promise.resolve({ id: RFQ_ID }),
    });
    expect(first.status).toBe(200);
    expect(getWorkspaceCatalogMatch).toHaveBeenCalledTimes(1);
    expect(loadCatalogStockByProductIds).not.toHaveBeenCalled();
    expect(executeRaw).toHaveBeenCalledTimes(1);
    const { getSnapshotPersistQueryCountForTests, resetSnapshotPersistQueryCountForTests } =
      await import("@/lib/convert-quote-suggestion-snapshot");
    expect(getSnapshotPersistQueryCountForTests()).toBe(1);
    resetSnapshotPersistQueryCountForTests();
    expect(first.headers.get("Server-Timing") ?? "").toContain("snap;dur=");
    expect(getConvertSuggestionSnapshot()).not.toBeNull();
    expect(getConvertSuggestionSnapshot()?.logicVersion).toBe(
      CATALOG_MATCH_LOGIC_VERSION
    );
    expect(getConvertSuggestionSnapshot()?.catalogFingerprint).toBe(
      activeCatalogFingerprint()
    );

    const second = await GET(new NextRequest(url), {
      params: Promise.resolve({ id: RFQ_ID }),
    });
    expect(second.status).toBe(200);
    expect(getWorkspaceCatalogMatch).toHaveBeenCalledTimes(1);
    expect(loadCatalogStockByProductIds).not.toHaveBeenCalled();
    expect(executeRaw).toHaveBeenCalledTimes(1);
    const secondTiming = second.headers.get("Server-Timing") ?? "";
    expect(secondTiming).toContain('src;dur=0;desc="snapshot"');
    expect(secondTiming).toMatch(/cached;dur=1/);

    findUnique.mockImplementation(async () => rfqRowForConvert());

    const { POST } = await import("@/app/api/rfqs/[id]/convert-quote/route");
    const convertRes = await POST(
      new NextRequest(`http://localhost/api/rfqs/${RFQ_ID}/convert-quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      }),
      { params: Promise.resolve({ id: RFQ_ID }) }
    );
    expect(convertRes.status).toBe(201);
    expect(getWorkspaceCatalogMatchSkipAi).not.toHaveBeenCalled();
    const timing = convertRes.headers.get("Server-Timing") ?? "";
    expect(timing).toContain('src;dur=0;desc="snapshot"');
    expect(timing).toContain("match;dur=0");

    const rfqAfterConvert = {
      ...(await findUnique()),
      updatedAt: new Date("2026-12-02T13:00:00.000Z"),
    };
    findUnique.mockImplementation(async () => rfqAfterConvert);

    const third = await GET(new NextRequest(url), {
      params: Promise.resolve({ id: RFQ_ID }),
    });
    expect(third.status).toBe(200);
    expect(getWorkspaceCatalogMatch).toHaveBeenCalledTimes(1);
    expect(third.headers.get("Server-Timing") ?? "").toContain(
      'src;dur=0;desc="snapshot"'
    );
  });

  it("cold hybrid convert runs matcher once and reports snap timing", async () => {
    setConvertSuggestionSnapshot(null);
    findUnique.mockImplementation(async () => ({
      id: RFQ_ID,
      updatedAt,
      customerName: "Buyer",
      customerCompany: "Co",
      customerEmail: "",
      customerPhone: "",
      parsedCategory: "NETWORKING",
      parsedSpecs: {
        items: [{ lineNumber: 1, description: "9U rack", quantity: 1, unit: "pcs" }],
      },
      subject: "Rack RFQ",
      rawText: "9U rack",
      productSelections: null,
      convertSuggestionSnapshot: null,
      party: null,
    }));

    getWorkspaceCatalogMatchSkipAi.mockImplementation(async () => hybridResult);

    const { POST } = await import("@/app/api/rfqs/[id]/convert-quote/route");
    const convertRes = await POST(
      new NextRequest(`http://localhost/api/rfqs/${RFQ_ID}/convert-quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      }),
      { params: Promise.resolve({ id: RFQ_ID }) }
    );
    expect(convertRes.status).toBe(201);
    expect(getWorkspaceCatalogMatchSkipAi).toHaveBeenCalledTimes(1);
    expect(getWorkspaceCatalogMatch).not.toHaveBeenCalled();
    expect(executeRaw).toHaveBeenCalledTimes(1);
    const timing = convertRes.headers.get("Server-Timing") ?? "";
    expect(timing).toContain("snap;dur=");
    expect(timing).toMatch(/src;dur=\d+;desc="hybrid"/);
  });
});