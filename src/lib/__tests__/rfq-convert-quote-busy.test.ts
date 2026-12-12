import { describe, expect, it } from "vitest";
import {
  RFQ_CONVERT_QUOTE_BUSY,
  clearRfqConvertQuoteBusy,
} from "@/lib/rfq-convert-quote-busy";

describe("clearRfqConvertQuoteBusy", () => {
  it("clears quote busy so Confirm update is enabled after preview loads", () => {
    expect(clearRfqConvertQuoteBusy(RFQ_CONVERT_QUOTE_BUSY)).toBe("");
  });

  it("recovers from preview errors without leaving Updating… stuck", () => {
    let busy = RFQ_CONVERT_QUOTE_BUSY;
    busy = clearRfqConvertQuoteBusy(busy);
    expect(busy).toBe("");
  });

  it("does not clear unrelated busy states", () => {
    expect(clearRfqConvertQuoteBusy("parse")).toBe("parse");
  });
});