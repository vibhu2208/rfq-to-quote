import { describe, expect, it } from "vitest";
import {
  buildClientPriceContextRows,
  buildVendorPriceContextRowsFromQuoteCosts,
} from "@/lib/product-price";

describe("buildClientPriceContextRows", () => {
  it("dedupes by quoteId and respects limit newest-first order", () => {
    const rows = buildClientPriceContextRows(
      [
        {
          quoteId: "q1",
          quoteNumber: "Q-1",
          clientName: "A Co",
          unitPrice: 100,
          quotedAt: "2026-01-03T00:00:00.000Z",
        },
        {
          quoteId: "q1",
          quoteNumber: "Q-1",
          clientName: "A Co",
          unitPrice: 99,
          quotedAt: "2026-01-03T00:00:00.000Z",
        },
        {
          quoteId: "q2",
          quoteNumber: "Q-2",
          clientName: "B Co",
          unitPrice: 200,
          quotedAt: "2026-01-02T00:00:00.000Z",
        },
        {
          quoteId: "q3",
          quoteNumber: "Q-3",
          clientName: "C Co",
          unitPrice: 300,
          quotedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      2
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]?.quoteId).toBe("q1");
    expect(rows[0]?.unitPrice).toBe(100);
    expect(rows[1]?.quoteId).toBe("q2");
  });

  it("skips non-positive unit prices", () => {
    expect(
      buildClientPriceContextRows(
        [
          {
            quoteId: "q0",
            quoteNumber: "Q-0",
            clientName: "Z",
            unitPrice: 0,
            quotedAt: "2026-01-01T00:00:00.000Z",
          },
        ],
        5
      )
    ).toEqual([]);
  });
});

describe("buildVendorPriceContextRowsFromQuoteCosts", () => {
  it("dedupes by quoteId, keeps vendor name and price, respects limit", () => {
    const rows = buildVendorPriceContextRowsFromQuoteCosts(
      [
        {
          quoteId: "q1",
          vendorName: "Vendor A",
          unitPrice: 50,
          at: "2026-01-03T00:00:00.000Z",
        },
        {
          quoteId: "q1",
          vendorName: "Vendor A",
          unitPrice: 49,
          at: "2026-01-03T00:00:00.000Z",
        },
        {
          quoteId: "q2",
          vendorName: "Vendor B",
          unitPrice: 60,
          at: "2026-01-02T00:00:00.000Z",
        },
      ],
      5
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      vendorId: "quote:q1",
      vendorName: "Vendor A",
      unitPrice: 50,
    });
    expect(rows[1]?.vendorName).toBe("Vendor B");
  });

  it("dedupes by normalized vendor name across quoteIds (newest row kept)", () => {
    const rows = buildVendorPriceContextRowsFromQuoteCosts(
      [
        {
          quoteId: "q-new",
          vendorName: "  Acme Supply  ",
          unitPrice: 55,
          at: "2026-01-05T00:00:00.000Z",
        },
        {
          quoteId: "q-old",
          vendorName: "acme supply",
          unitPrice: 40,
          at: "2026-01-01T00:00:00.000Z",
        },
        {
          quoteId: "q-other",
          vendorName: "Other Vendor",
          unitPrice: 70,
          at: "2026-01-02T00:00:00.000Z",
        },
      ],
      5
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      vendorId: "quote:q-new",
      vendorName: "Acme Supply",
      unitPrice: 55,
    });
    expect(rows[1]?.vendorName).toBe("Other Vendor");
  });
});