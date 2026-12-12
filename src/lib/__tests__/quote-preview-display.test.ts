import { describe, expect, it } from "vitest";
import {
  buildQuotePreviewTableLines,
  formatQuotePreviewTotalQty,
  formatTotalsQuantity,
  quoteLineTaxAmount,
  quotePreviewQtyTotal,
  quotePreviewTableTotalTax,
  quoteTotalsUnitKey,
} from "@/lib/quote-preview-display";

describe("quote preview display totals", () => {
  it("uses editor gstAmount for the table total tax (includes freight GST)", () => {
    const calc = {
      lineTotals: [5333.26],
      subtotal: 5333.26,
      discountAmount: 0,
      taxable: 5833.26,
      gstAmount: 719.99,
      cgstAmount: 360,
      sgstAmount: 359.99,
      igstAmount: 0,
      gstSplit: "CGST_SGST" as const,
      gstByRate: [[12, 719.99]],
      otherTaxAmount: 0,
      deliveryCharge: 500,
      grandTotal: 6053.25,
    };
    const lines = [{ qty: 1, unitPrice: 5333.26, taxRate: 12, discountPercent: 0 }];
    const lineTaxSum = lines.reduce((s, l) => s + quoteLineTaxAmount(l, true), 0);
    expect(lineTaxSum).toBeLessThan(calc.gstAmount);
    expect(quotePreviewTableTotalTax(calc, true)).toBe(719.99);
  });

  it("adds a freight row when delivery charge is taxed", () => {
    const calc = {
      lineTotals: [100],
      subtotal: 100,
      discountAmount: 0,
      taxable: 600,
      gstAmount: 108,
      cgstAmount: 54,
      sgstAmount: 54,
      igstAmount: 0,
      gstSplit: "CGST_SGST" as const,
      gstByRate: [[18, 108]],
      otherTaxAmount: 0,
      deliveryCharge: 500,
      grandTotal: 708,
    };
    const rows = buildQuotePreviewTableLines(
      [
        {
          key: "1",
          description: "Cable",
          qty: 1,
          unit: "nos",
          unitPrice: 100,
          taxRate: 18,
        },
      ],
      calc,
      true
    );
    expect(rows.some((r) => r.key === "__freight__")).toBe(true);
    expect(quotePreviewQtyTotal(rows)).toBe(1);
  });

  it("sums numeric quantities and formats the total row label", () => {
    const rows = [
      { qty: 1, unit: "nos" },
      { qty: 4, unit: "nos" },
      { qty: 2, unit: "nos" },
    ];
    expect(quotePreviewQtyTotal(rows)).toBe(7);
    expect(formatQuotePreviewTotalQty(quotePreviewQtyTotal(rows))).toBe("7");
  });

  it("coerces string qty values when summing", () => {
    const rows = [
      { qty: "1" as unknown as number, unit: "nos" },
      { qty: "4" as unknown as number, unit: "nos" },
    ];
    expect(quotePreviewQtyTotal(rows)).toBe(5);
  });

  it("leaves the total qty blank when the sum is not a valid number", () => {
    expect(formatQuotePreviewTotalQty(Number.NaN)).toBe("");
    expect(formatQuotePreviewTotalQty(0)).toBe("");
  });
});

describe("formatTotalsQuantity", () => {
  it("appends a unit when all lines share the same unit (case-insensitive)", () => {
    expect(
      formatTotalsQuantity(
        [
          { qty: 2, unit: "pcs" },
          { qty: 4, unit: "PCS" },
        ],
        true
      )
    ).toBe("6 PCS");
    expect(
      formatTotalsQuantity(
        [
          { qty: 1, unit: "Nos" },
          { qty: 2, unit: "nos" },
        ],
        true
      )
    ).toBe("3 NOS");
  });

  it("returns only the numeric total when units differ", () => {
    expect(
      formatTotalsQuantity(
        [
          { qty: 2, unit: "pcs" },
          { qty: 4, unit: "box" },
        ],
        true
      )
    ).toBe("6");
  });

  it("omits unit suffix when showUnit is false", () => {
    expect(
      formatTotalsQuantity([{ qty: 3, unit: "pcs" }], false)
    ).toBe("3");
  });

  it("treats blank units as the default unit for totals", () => {
    expect(
      formatTotalsQuantity(
        [
          { qty: 1, unit: "" },
          { qty: 2 },
        ],
        true
      )
    ).toBe("3 NOS");
  });

  it("does not append one unit when blank default mixes with another unit", () => {
    expect(
      formatTotalsQuantity(
        [
          { qty: 1, unit: "" },
          { qty: 2, unit: "pcs" },
        ],
        true
      )
    ).toBe("3");
  });

  it("collapses pc/pcs for unit comparison", () => {
    expect(quoteTotalsUnitKey("PC")).toBe(quoteTotalsUnitKey("pcs"));
  });
});