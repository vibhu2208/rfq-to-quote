import { describe, expect, it } from "vitest";
import {
  estimateQuoteDocumentPageCount,
  formatQuotePreviewPageLabel,
} from "@/lib/quote-preview-display";
import { QUOTE_CLOSING } from "@/lib/quote-format";

describe("estimateQuoteDocumentPageCount", () => {
  it("returns at least 2 pages when closing block follows a filled table", () => {
    const pages = estimateQuoteDocumentPageCount({
      tableLineCount: 6,
      termsText: "Payment within 30 days.\nFreight extra.",
      closingText: QUOTE_CLOSING,
    });
    expect(pages).toBeGreaterThanOrEqual(2);
    expect(formatQuotePreviewPageLabel(pages)).toMatch(/Page 1 of [2-9]/);
  });

  it("never returns less than one page", () => {
    expect(
      estimateQuoteDocumentPageCount({
        tableLineCount: 0,
        termsText: "",
        closingText: "",
      })
    ).toBeGreaterThanOrEqual(1);
  });
});