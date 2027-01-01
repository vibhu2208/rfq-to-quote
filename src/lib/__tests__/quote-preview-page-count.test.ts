import { describe, expect, it } from "vitest";
import {
  estimateQuoteDocumentPageCount,
  formatQuotePreviewPageLabel,
  formatQuotePreviewPageLabelAt,
  planQuotePreviewPagination,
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

  it("keeps all table rows on page 1 when only the closing block moves to page 2", () => {
    const pages = estimateQuoteDocumentPageCount(twoPageExample);
    if (pages < 2) return;
    const onFirst = quotePreviewTableRowsOnFirstPage(twoPageExample);
    expect(onFirst).toBe(twoPageExample.tableLineCount);
    const plan = planQuotePreviewPagination(twoPageExample);
    expect(plan.totalsOnFirstPage).toBe(true);
    expect(plan.termsOnFirstPage).toBe(true);
    expect(plan.closingOnFirstPage).toBe(false);
  });

  it("keeps seven lines and totals on page 1 with closing on page 2 (Q-2026-0286 layout)", () => {
    const sevenLines = {
      tableLineCount: 7,
      termsText: "",
      closingText: QUOTE_CLOSING,
    };
    expect(estimateQuoteDocumentPageCount(sevenLines)).toBe(2);
    expect(quotePreviewTableRowsOnFirstPage(sevenLines)).toBe(7);
    const plan = planQuotePreviewPagination(sevenLines);
    expect(plan.totalsOnFirstPage).toBe(true);
    expect(plan.closingOnFirstPage).toBe(false);
  });

  it("splits table rows when the table alone exceeds the first page", () => {
    const plan = planQuotePreviewPagination({
      tableLineCount: 22,
      termsText: "",
      closingText: QUOTE_CLOSING,
    });
    expect(plan.pageCount).toBeGreaterThanOrEqual(2);
    expect(plan.firstPageTableRowCount).toBeGreaterThan(0);
    expect(plan.firstPageTableRowCount).toBeLessThan(22);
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