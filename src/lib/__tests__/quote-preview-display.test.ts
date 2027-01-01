import { describe, expect, it } from "vitest";
import {
  buildQuotePreviewTableLines,
  formatQuotePreviewTotalQty,
  formatTotalsQuantity,
  freightTaxRateFromLines,
  quoteLineTaxAmount,
  quotePreviewLineTaxAndAmount,
  quotePreviewQtyTotal,
  quotePreviewTableTotalTax,
  quoteTotalsUnitKey,
} from "@/lib/quote-preview-display";
import { calculateQuoteTotals, quoteDocumentLineResults } from "@/lib/tax";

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

describe("freightTaxRateFromLines", () => {
  it("uses the max line rate without flooring at 18%", () => {
    expect(freightTaxRateFromLines([{ taxRate: 5 }, { taxRate: 12 }])).toBe(12);
    expect(freightTaxRateFromLines([{ taxRate: 28 }])).toBe(28);
  });

  it("returns 0 when all lines are zero-rated", () => {
    expect(freightTaxRateFromLines([{ taxRate: 0 }, { taxRate: 0 }])).toBe(0);
  });

  it("defaults to 18% when there are no product lines", () => {
    expect(freightTaxRateFromLines([])).toBe(18);
    expect(freightTaxRateFromLines([], 12)).toBe(12);
  });
});

describe("freight GST alignment with calculateQuoteTotals", () => {
  const baseCalcInput = {
    withGst: true as const,
    buyerState: "Gujarat",
    sellerState: "Gujarat",
    discountAmount: 0,
    discountPercent: 0,
    otherTaxAmount: 0,
  };

  function assertTableTaxMatchesCalc(
    productLines: Array<{
      key: string;
      description: string;
      qty: number;
      unit: string;
      unitPrice: number;
      taxRate: number;
      discountPercent?: number;
    }>,
    deliveryCharge: number
  ) {
    const calc = calculateQuoteTotals({
      ...baseCalcInput,
      lines: productLines.map((line) => ({
        qty: line.qty,
        unitPrice: line.unitPrice,
        taxRate: line.taxRate,
        discountPercent: line.discountPercent ?? 0,
      })),
      deliveryCharge,
    });
    const displayLines = buildQuotePreviewTableLines(productLines, calc, true);
    const freightRow = displayLines.find((row) => row.key === "__freight__");
    const expectedFreightRate = freightTaxRateFromLines(productLines);
    expect(freightRow?.taxRate).toBe(expectedFreightRate);
    const rowTaxSum = displayLines.reduce(
      (sum, line) => sum + quoteLineTaxAmount(line, true),
      0
    );
    expect(rowTaxSum).toBe(calc.gstAmount);
    expect(quotePreviewTableTotalTax(calc, true)).toBe(calc.gstAmount);
    return { calc, freightRow, displayLines };
  }

  it("mixed 5% and 12% lines tax freight at 12% on ₹1,000", () => {
    const productLines = [
      {
        key: "a",
        description: "Item A",
        qty: 1,
        unit: "nos",
        unitPrice: 1000,
        taxRate: 5,
      },
      {
        key: "b",
        description: "Item B",
        qty: 1,
        unit: "nos",
        unitPrice: 1000,
        taxRate: 12,
      },
    ];
    const { freightRow, calc } = assertTableTaxMatchesCalc(productLines, 1000);
    expect(freightRow?.taxRate).toBe(12);
    expect(quoteLineTaxAmount(freightRow!, true)).toBe(120);
    expect(calc.gstAmount).toBe(290);
  });

  it("28% lines pass the higher rate through to freight", () => {
    const productLines = [
      {
        key: "1",
        description: "Luxury",
        qty: 1,
        unit: "nos",
        unitPrice: 100,
        taxRate: 28,
      },
    ];
    const { freightRow } = assertTableTaxMatchesCalc(productLines, 500);
    expect(freightRow?.taxRate).toBe(28);
    expect(quoteLineTaxAmount(freightRow!, true)).toBe(140);
  });

  it("zero-rated lines apply 0% GST to freight", () => {
    const productLines = [
      {
        key: "1",
        description: "Exempt",
        qty: 2,
        unit: "nos",
        unitPrice: 50,
        taxRate: 0,
      },
    ];
    const { freightRow, calc } = assertTableTaxMatchesCalc(productLines, 200);
    expect(freightRow?.taxRate).toBe(0);
    expect(quoteLineTaxAmount(freightRow!, true)).toBe(0);
    expect(calc.gstAmount).toBe(0);
  });
});

describe("quotePreviewLineTaxAndAmount with header discount (KAN-336)", () => {
  it("allocates header discount into line tax and amount so rows sum to summary GST", () => {
    const lines = [
      {
        key: "a",
        description: "Item A",
        qty: 1,
        unit: "nos",
        unitPrice: 1000,
        taxRate: 18,
        discountPercent: 0,
      },
      {
        key: "b",
        description: "Item B",
        qty: 1,
        unit: "nos",
        unitPrice: 1000,
        taxRate: 18,
        discountPercent: 0,
      },
    ];
    const calcInput = {
      lines: lines.map((line) => ({
        qty: line.qty,
        unitPrice: line.unitPrice,
        taxRate: line.taxRate,
        discountPercent: 0,
      })),
      withGst: true as const,
      buyerState: "Gujarat",
      sellerState: "Gujarat",
      deliveryCharge: 0,
      discountPercent: 10,
      discountAmount: 0,
    };
    const calc = calculateQuoteTotals(calcInput);
    const docLines = quoteDocumentLineResults(calcInput);
    const lineTaxSum = lines.reduce((sum, line, index) => {
      const { tax } = quotePreviewLineTaxAndAmount(
        line,
        index,
        calcInput,
        docLines,
        calc.gstSplit
      );
      return sum + tax;
    }, 0);
    expect(calc.discountAmount).toBe(200);
    expect(Math.round(lineTaxSum * 100) / 100).toBe(calc.gstAmount);
    expect(docLines[0]?.taxableValue).toBeLessThan(1000);
  });
});