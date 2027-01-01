import { describe, expect, it } from "vitest";
import {
  estimateQuoteDocumentPageCount,
  formatQuotePreviewPageLabel,
  formatQuotePreviewPageLabelAt,
  quotePreviewTableRowsOnFirstPage,
} from "@/lib/quote-preview-display";
import { QUOTE_CLOSING } from "@/lib/quote-format";

const twoPageExample = {
  tableLineCount: 6,
  termsText: "Payment within 30 days.\nFreight extra.",
  closingText: QUOTE_CLOSING,
};

describe("estimateQuoteDocumentPageCount", () => {
  it("returns at least 2 pages when closing block follows a filled table", () => {
    const pages = estimateQuoteDocumentPageCount(twoPageExample);
    expect(pages).toBeGreaterThanOrEqual(2);
    expect(formatQuotePreviewPageLabel(pages)).toMatch(/Page 1 of [2-9]/);
    expect(formatQuotePreviewPageLabelAt(2, pages)).toMatch(/Page 2 of [2-9]/);
  });

  it("splits table rows before totals when page count exceeds one", () => {
    const pages = estimateQuoteDocumentPageCount(twoPageExample);
    if (pages < 2) return;
    const onFirst = quotePreviewTableRowsOnFirstPage(twoPageExample);
    expect(onFirst).toBeGreaterThan(0);
    expect(onFirst).toBeLessThan(twoPageExample.tableLineCount);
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