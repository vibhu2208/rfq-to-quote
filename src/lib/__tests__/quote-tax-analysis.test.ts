import { describe, expect, it } from "vitest";
import { formatQuoteTaxAnalysis } from "@/lib/quote-tax-analysis";

describe("formatQuoteTaxAnalysis", () => {
  it("keeps per-rate CGST/SGST buckets when freight is taxed on mixed rates", () => {
    const text = formatQuoteTaxAnalysis({
      calc: {
        lineTotals: [1000, 1000],
        subtotal: 2000,
        discountAmount: 0,
        taxable: 2500,
        gstAmount: 270,
        cgstAmount: 135,
        sgstAmount: 135,
        igstAmount: 0,
        gstSplit: "CGST_SGST",
        gstByRate: [
          [9, 90],
          [6, 60],
          [18, 90],
        ],
        otherTaxAmount: 0,
        deliveryCharge: 500,
        grandTotal: 2770,
      },
      withGst: true,
      lines: [
        { qty: 10, unitPrice: 100, taxRate: 9, discountPercent: 0 },
        { qty: 10, unitPrice: 100, taxRate: 6, discountPercent: 0 },
        {
          qty: 1,
          unitPrice: 500,
          taxRate: 18,
          discountPercent: 0,
          description: "Freight / forwarding charges",
          unit: "lot",
        },
      ],
      discountPercent: 0,
    });

    expect(text).toContain("CGST@4.5%");
    expect(text).toContain("CGST@3%");
    expect(text).toContain("CGST@9% 45.00");
    expect(text).toContain("Freight: 500.00");
    expect(text).not.toMatch(/CGST 135\.00/);
  });

  it("includes freight GST in CGST/SGST when freight is taxed", () => {
    const text = formatQuoteTaxAnalysis({
      calc: {
        lineTotals: [10000],
        subtotal: 10000,
        discountAmount: 0,
        taxable: 10500,
        gstAmount: 1890,
        cgstAmount: 945,
        sgstAmount: 945,
        igstAmount: 0,
        gstSplit: "CGST_SGST",
        gstByRate: [[18, 1890]],
        otherTaxAmount: 0,
        deliveryCharge: 500,
        grandTotal: 12390,
      },
      withGst: true,
      lines: [{ qty: 1, unitPrice: 10000, taxRate: 18, discountPercent: 0 }],
      discountPercent: 0,
    });

    expect(text).toContain("Freight: 500.00");
    expect(text).toContain("CGST");
    expect(text).toContain("945.00");
    expect(text).toContain("SGST");
  });
});