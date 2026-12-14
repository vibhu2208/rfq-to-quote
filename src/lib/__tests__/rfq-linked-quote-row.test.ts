import { describe, expect, it } from "vitest";
import {
  rfqLinkedQuoteDisplayDate,
  rfqLinkedQuoteGrandTotalNumber,
} from "@/lib/rfq-linked-quote-row";

describe("rfq linked quote row helpers", () => {
  it("prefers updatedAt over createdAt for display", () => {
    expect(
      rfqLinkedQuoteDisplayDate({
        updatedAt: "2026-02-10T12:00:00.000Z",
        createdAt: "2026-01-01T00:00:00.000Z",
      })
    ).toBe("2026-02-10T12:00:00.000Z");
    expect(
      rfqLinkedQuoteDisplayDate({
        createdAt: "2026-01-01T00:00:00.000Z",
      })
    ).toBe("2026-01-01T00:00:00.000Z");
  });

  it("normalizes grand totals from number, string, or decimal-like objects", () => {
    expect(rfqLinkedQuoteGrandTotalNumber(46141)).toBe(46141);
    expect(rfqLinkedQuoteGrandTotalNumber("46141.5")).toBe(46141.5);
    expect(
      rfqLinkedQuoteGrandTotalNumber({
        toNumber: () => 1234.56,
      })
    ).toBe(1234.56);
    expect(rfqLinkedQuoteGrandTotalNumber(null)).toBeNull();
  });
});