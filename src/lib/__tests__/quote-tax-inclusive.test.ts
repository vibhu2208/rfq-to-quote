import { describe, expect, it } from "vitest";
import { calculateQuoteTotals } from "@/lib/tax";
import { quoteLineAmounts } from "@/lib/quote-discount";
import { applyMarkupPercentToLines } from "@/lib/quote-markup";

const base = {
  withGst: true,
  buyerState: "Maharashtra",
  sellerState: "Maharashtra",
  gstMode: "CGST_SGST" as const,
};

describe("price includes tax", () => {
  it("splits the typed price into rate and GST", () => {
    const calc = calculateQuoteTotals({
      ...base,
      lines: [{ qty: 1, unitPrice: 118, taxRate: 18, taxInclusive: true }],
    });
    expect(calc.subtotal).toBe(100);
    expect(calc.gstAmount).toBe(18);
    expect(calc.grandTotal).toBe(118);
  });

  it.each([1, 99.99, 100, 999, 12345.67])(
    "keeps the total equal to the typed price (%s)",
    (price) => {
      for (const gstMode of ["CGST_SGST", "IGST"] as const) {
        const calc = calculateQuoteTotals({
          ...base,
          gstMode,
          lines: [{ qty: 3, unitPrice: price, taxRate: 18, taxInclusive: true }],
        });
        expect(calc.grandTotal).toBe(Math.round(price * 300) / 100);
      }
    }
  );

  it("mixes ticked and unticked lines", () => {
    const calc = calculateQuoteTotals({
      ...base,
      lines: [
        { qty: 1, unitPrice: 118, taxRate: 18, taxInclusive: true },
        { qty: 1, unitPrice: 100, taxRate: 18 },
      ],
    });
    expect(calc.gstAmount).toBe(36);
    expect(calc.grandTotal).toBe(236);
  });

  it("applies a whole-quote discount to the pre-tax value", () => {
    const calc = calculateQuoteTotals({
      ...base,
      discountPercent: 10,
      lines: [{ qty: 1, unitPrice: 118, taxRate: 18, taxInclusive: true }],
    });
    expect(calc.grandTotal).toBe(106.2);
  });

  it("is ignored on quotes without GST", () => {
    const line = { qty: 1, unitPrice: 118, taxRate: 18, taxInclusive: true };
    expect(calculateQuoteTotals({ ...base, withGst: false, lines: [line] }).grandTotal).toBe(118);
    expect(quoteLineAmounts(line, false)).toEqual({ taxable: 118, tax: 0, amount: 118 });
  });

  it("marks up from cost, then adds GST back on ticked lines", () => {
    const [line] = applyMarkupPercentToLines(
      [{ qty: 1, unitPrice: 0, costPrice: 100, taxRate: 18, taxInclusive: true }],
      10
    );
    expect(line.unitPrice).toBe(129.8);
  });
});
