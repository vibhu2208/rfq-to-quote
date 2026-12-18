import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/dashboard/stats-cache", () => ({
  revalidateDashboardStats: vi.fn(),
}));

vi.mock("@/lib/quotes-list-stats-cache", () => ({
  invalidateQuoteListCaches: vi.fn(),
}));

vi.mock("@/lib/company", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/company")>();
  return {
    ...actual,
    getCompanyConfig: () => ({
      ...actual.getCompanyConfig(),
      sellerState: "MH",
      paymentTerms: "Against Delivery",
    }),
  };
});

const { findUnique, quoteLineCount, queryRaw } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  quoteLineCount: vi.fn(),
  queryRaw: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    quote: { findUnique },
    quoteLineItem: { count: quoteLineCount },
    $queryRaw: queryRaw,
  },
}));

import { persistQuoteFullUpdate } from "@/lib/quote-persist";

describe("persistQuoteFullUpdate zero-row hardening", () => {
  beforeEach(() => {
    findUnique.mockReset();
    quoteLineCount.mockReset();
    queryRaw.mockReset();
  });

  it("never returns HTTP 200 when the Quote UPDATE returns no row (version conflict)", async () => {
    queryRaw.mockResolvedValue([]);
    findUnique.mockResolvedValue({ version: 116, updatedAt: new Date("2026-12-12T03:51:30.152Z") });

    const res = await persistQuoteFullUpdate(
      "quote-1",
      {
        lineItems: [
          {
            id: "cmwline1",
            description: "A",
            qty: 1,
            unit: "nos",
            unitPrice: 10,
            taxRate: 18,
            sortOrder: 0,
          },
        ],
        subtotal: 10,
        gstAmount: 1.8,
        grandTotal: 11.8,
        expectedVersion: 115,
      },
      { touchLineItems: true }
    );

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("conflict");
  });

  it("returns 409 instead of 200 when the upsert hits a unique violation", async () => {
    queryRaw.mockRejectedValue(
      Object.assign(new Error("Unique constraint failed: 23505"), { code: "P2010" })
    );

    const res = await persistQuoteFullUpdate(
      "quote-1",
      {
        lineItems: [
          {
            id: "duplicate-id",
            description: "A",
            qty: 1,
            unit: "nos",
            unitPrice: 10,
            taxRate: 18,
            sortOrder: 0,
          },
          {
            id: "duplicate-id",
            description: "B",
            qty: 1,
            unit: "nos",
            unitPrice: 20,
            taxRate: 18,
            sortOrder: 1,
          },
        ],
        subtotal: 30,
        gstAmount: 5.4,
        grandTotal: 35.4,
      },
      { touchLineItems: true }
    );

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("persist_conflict");
  });

  it("does not 500 when CTE lineCount is stale 0 but lines were written (empty→1 line)", async () => {
    queryRaw.mockResolvedValue([
      {
        id: "quote-1",
        quoteNumber: "Q-1",
        status: "DRAFT",
        version: 2,
        updatedAt: new Date("2026-12-16T10:00:00.000Z"),
        subtotal: 10,
        gstAmount: 1.8,
        grandTotal: 11.8,
        rfqId: null,
        // Same-statement base-table COUNT cannot see sibling INSERT CTEs.
        lineCount: 0,
      },
    ]);
    quoteLineCount.mockResolvedValue(1);

    const res = await persistQuoteFullUpdate(
      "quote-1",
      {
        lineItems: [
          {
            id: "cmwline1",
            description: "A",
            qty: 1,
            unit: "nos",
            unitPrice: 10,
            taxRate: 18,
            sortOrder: 0,
          },
        ],
        subtotal: 10,
        gstAmount: 1.8,
        grandTotal: 11.8,
      },
      { touchLineItems: true }
    );

    expect(res.status).toBe(200);
    expect(quoteLineCount).toHaveBeenCalledWith({ where: { quoteId: "quote-1" } });
  });

  it("returns 500 when a follow-up line count still mismatches the payload", async () => {
    queryRaw.mockResolvedValue([
      {
        id: "quote-1",
        quoteNumber: "Q-1",
        status: "DRAFT",
        version: 2,
        updatedAt: new Date("2026-12-16T10:00:00.000Z"),
        subtotal: 10,
        gstAmount: 1.8,
        grandTotal: 11.8,
        rfqId: null,
        lineCount: 1,
      },
    ]);
    quoteLineCount.mockResolvedValue(0);

    const res = await persistQuoteFullUpdate(
      "quote-1",
      {
        lineItems: [
          {
            id: "cmwline1",
            description: "A",
            qty: 1,
            unit: "nos",
            unitPrice: 10,
            taxRate: 18,
            sortOrder: 0,
          },
        ],
        subtotal: 10,
        gstAmount: 1.8,
        grandTotal: 11.8,
      },
      { touchLineItems: true }
    );

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.code).toBe("line_persist_mismatch");
  });
});