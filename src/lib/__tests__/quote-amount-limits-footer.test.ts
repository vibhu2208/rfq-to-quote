import { describe, expect, it } from "vitest";
import { MAX_QUOTE_MONEY } from "@/lib/accounting/money";
import {
  quoteGrandTotalForListFooterSum,
  sumQuoteGrandTotalsForListFooter,
} from "@/lib/quote-amount-limits";

describe("quote list footer aggregate amounts", () => {
  it("includes normal totals and omits stored outliers above the footer cap", () => {
    const outlier = 35_400_507_293.76;
    expect(outlier).toBeLessThanOrEqual(MAX_QUOTE_MONEY);
    expect(quoteGrandTotalForListFooterSum(outlier)).toBe(0);
    expect(quoteGrandTotalForListFooterSum(4_800_000)).toBe(4_800_000);

    const sum = sumQuoteGrandTotalsForListFooter([
      outlier,
      4_800_000,
      100_000,
      50_000,
    ]);
    expect(sum).toBe(4_950_000);
  });

  it("treats invalid amounts as zero in the footer sum", () => {
    expect(sumQuoteGrandTotalsForListFooter([-1, Number.NaN, 25])).toBe(25);
  });
});