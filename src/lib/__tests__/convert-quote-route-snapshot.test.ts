import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { Decimal } from "@prisma/client/runtime/library";

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: async (fn: () => unknown) => {
      await fn();
    },
  };
});

const invalidateQuoteListCaches = vi.fn();

vi.mock("@/lib/quotes-list-stats-cache", () => ({
  invalidateQuoteListCaches: (...args: unknown[]) => invalidateQuoteListCaches(...args),
}));

vi.mock("@/lib/api", () => ({
  requireSession: vi.fn(async () => ({
    session: { user: { id: "test-user" } },
    error: null,
  })),
}));

vi.mock("@/lib/access/scope", () => ({
  getAccessScope: vi.fn(async () => ({
    userId: "test-user",
    organisationId: "org-1",
    canViewAllLeads: true,
    canAssignLeads: true,
  })),
}));

vi.mock("@/lib/leads/activity", () => ({
  logLeadActivity: vi.fn(async () => {}),
}));

vi.mock("@/lib/rfq-product-selections-persist", () => ({
  persistRfqProductSelections: vi.fn(async () => {}),
}));

vi.mock("@/lib/active-catalog", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/active-catalog")>();
  return {
    ...actual,
    ensureActiveCatalogWarm: vi.fn(async () => {}),
    resolveCatalogProductsForQuote: vi.fn(async (ids: string[]) =>
      ids.map((id) => ({
        id,
        name: id,
        description: "",
        unit: "pcs",
        offerPrice: new Decimal(1000),
        lastPrice: new Decimal(1000),
        basePrice: new Decimal(700),
        taxRate: new Decimal(18),
      }))
    ),
    consumeLastCatalogLoadMs: vi.fn(() => 999),
  };
});

vi.mock("@/lib/rfq-workspace-match-cache", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/rfq-workspace-match-cache")>();
  return {
    ...actual,
    getWorkspaceCatalogMatchSkipAi: vi.fn(async () => {
      throw new Error("getWorkspaceCatalogMatchSkipAi should not run");
    }),
    peekWorkspaceWeightedCatalogMatch: vi.fn(() => null),
  };
});

vi.mock("@/lib/quotes", () => ({
  nextQuoteNumber: vi.fn(async () => "Q-SNAPSHOT-1"),
  decimalToNumber: (value: unknown) => {
    if (value == null) return 0;
    if (typeof value === "number") return value;
    return Number(value);
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    rfq: {
      findUnique: vi.fn(),
      findFirst: vi.fn(async () => ({
        id: "cmx65zu2o0001fm3kgu558kha",
        assignedToUserId: "test-user",
        organisationId: "org-1",
      })),
      update: vi.fn(async () => ({})),
    },
    $transaction: vi.fn(),
  },
}));

import { prisma } from "@/lib/prisma";
import { POST } from "@/app/api/rfqs/[id]/convert-quote/route";
import { getWorkspaceCatalogMatchSkipAi } from "@/lib/rfq-workspace-match-cache";

const RFQ_ID = "cmx65zu2o0001fm3kgu558kha";
const updatedAt = new Date("2026-12-02T09:30:00.000Z");

const legacySnapshot = {
  v: 1,
  lines: [
    {
      qty: 1,
      unit: "pcs",
      aliasName: "8CH HD DVR",
      productId: "cmvtojoa80025m3igdjoffh1q",
      rfqLineId: 1,
      unitPrice: 4500,
    },
    {
      qty: 2,
      unit: "pcs",
      aliasName: "2MP Dome Camera",
      productId: "p-dome-2mp",
      rfqLineId: 2,
      unitPrice: 1100,
    },
    {
      qty: 1,
      unit: "pcs",
      aliasName: "Accessories",
      productId: "p-acc",
      rfqLineId: 3,
      unitPrice: 2100,
    },
  ],
};

describe("POST /api/rfqs/[id]/convert-quote drawer snapshot", () => {
  let lineCreateMany: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    invalidateQuoteListCaches.mockClear();
    lineCreateMany = vi.fn(async () => ({ count: 3 }));
    vi.mocked(prisma.rfq.findUnique).mockResolvedValue({
      id: RFQ_ID,
      updatedAt,
      customerName: "QA Buyer",
      customerCompany: "QA Co",
      customerEmail: "",
      customerPhone: "",
      parsedSpecs: {
        items: [
          {
            lineNumber: 1,
            description: "8CH HD DVR",
            quantity: 1,
            unit: "pcs",
          },
          {
            lineNumber: 2,
            description: "2MP Dome Camera",
            quantity: 2,
            unit: "pcs",
          },
          {
            lineNumber: 3,
            description: "Accessories",
            quantity: 1,
            unit: "pcs",
          },
        ],
      },
      parsedCategory: "NETWORKING",
      subject: "QA RFQ",
      rawText: "",
      productSelections: {
        lineSelection: {},
        selectionSource: {},
        selectedIds: [],
        extras: [],
        addedLines: [],
      },
      convertSuggestionSnapshot: legacySnapshot,
      party: null,
    } as never);

    vi.mocked(prisma.$transaction).mockImplementation(async (fn) => {
      const tx = {
        quote: {
          create: vi.fn(async (args: { data: Record<string, unknown> }) => ({
            id: "quote-snapshot-1",
            quoteNumber: args.data.quoteNumber ?? "Q-SNAPSHOT-1",
          })),
        },
        quoteLineItem: {
          createMany: lineCreateMany,
        },
      };
      return fn(tx as never);
    });
  });

  it("uses DB snapshot when productSelections shell is empty (matcher not called)", async () => {
    const req = new NextRequest(
      `http://localhost/api/rfqs/${RFQ_ID}/convert-quote`,
      { method: "POST", headers: { "Content-Type": "application/json" } }
    );
    const res = await POST(req, {
      params: Promise.resolve({ id: RFQ_ID }),
    });
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.id).toBe("quote-snapshot-1");
    expect(invalidateQuoteListCaches).toHaveBeenCalledTimes(1);

    const timing = res.headers.get("Server-Timing") ?? "";
    expect(timing).toContain('src;dur=0;desc="snapshot"');
    expect(timing).toContain("match;dur=0");

    expect(getWorkspaceCatalogMatchSkipAi).not.toHaveBeenCalled();

    expect(lineCreateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({
            productId: "cmvtojoa80025m3igdjoffh1q",
            unitPrice: 4500,
            qty: 1,
            rfqLineId: 1,
          }),
          expect.objectContaining({
            productId: "p-dome-2mp",
            unitPrice: 1100,
            qty: 2,
            rfqLineId: 2,
          }),
          expect.objectContaining({
            productId: "p-acc",
            unitPrice: 2100,
            qty: 1,
            rfqLineId: 3,
          }),
        ]),
      })
    );
  });
});