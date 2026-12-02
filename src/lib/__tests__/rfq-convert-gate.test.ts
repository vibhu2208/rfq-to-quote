import { describe, expect, it } from "vitest";
import { rfqConvertQuoteClickable } from "@/lib/rfq-convert-gate";

describe("rfqConvertQuoteClickable", () => {
  it("allows convert while matches and selections are still loading", () => {
    expect(
      rfqConvertQuoteClickable({ loading: false, hasRfq: true, busy: "" })
    ).toBe(true);
  });

  it("blocks until the RFQ shell has loaded", () => {
    expect(
      rfqConvertQuoteClickable({ loading: true, hasRfq: false, busy: "" })
    ).toBe(false);
  });

  it("blocks parse and other busy work but not the quote POST", () => {
    expect(
      rfqConvertQuoteClickable({ loading: false, hasRfq: true, busy: "parse" })
    ).toBe(false);
    expect(
      rfqConvertQuoteClickable({ loading: false, hasRfq: true, busy: "quote" })
    ).toBe(true);
  });
});