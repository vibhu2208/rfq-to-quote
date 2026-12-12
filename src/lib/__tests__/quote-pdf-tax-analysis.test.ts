import { describe, expect, it } from "vitest";
import { getCompanyConfig } from "@/lib/company";
import {
  QUOTE_FREIGHT_ROW_DESCRIPTION,
  quoteProductLinesForTotals,
} from "@/lib/quote-preview-display";
import { formatQuoteTaxAnalysis } from "@/lib/quote-tax-analysis";
import { calculateQuoteTotals } from "@/lib/tax";

function pdfStyleTaxAnalysis(input: {
  lineItems: Array<{
    description: string;
    unit: string;
    qty: number;
    unitPrice: number;
    taxRate: number;
    discountPercent?: number;
  }>;
  buyerState: string;
  deliveryCharge: number;
  discountAmount: number;
  discountPercent?: number;
  grandTotal: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
}) {
  const company = getCompanyConfig();
  const withGst = true;
  const productLines = quoteProductLinesForTotals(input.lineItems);
  const calc = calculateQuoteTotals({
    lines: productLines.map((line) => ({
      qty: line.qty,
      unitPrice: line.unitPrice,
      taxRate: line.taxRate,
      discountPercent: line.discountPercent ?? 0,
    })),
    withGst,
    buyerState: input.buyerState,
    sellerState: company.sellerState,
    deliveryCharge: input.deliveryCharge,
    discountAmount: input.discountAmount,
    discountPercent: input.discountPercent ?? 0,
    otherTaxAmount: 0,
  });
  const taxText = formatQuoteTaxAnalysis({
    calc,
    withGst,
    lines: input.lineItems.map((line) => ({
      qty: line.qty,
      unitPrice: line.unitPrice,
      taxRate: line.taxRate,
      discountPercent: line.discountPercent,
    })),
    discountPercent: input.discountPercent,
  });
  return { calc, taxText };
}

describe("PDF tax analysis freight", () => {
  it("counts freight once when the PDF table includes a freight row", () => {
    const deliveryCharge = 500;
    const lineItems = [
      {
        description: "Cable",
        unit: "nos",
        qty: 1,
        unitPrice: 10000,
        taxRate: 18,
        discountPercent: 0,
      },
      {
        description: QUOTE_FREIGHT_ROW_DESCRIPTION,
        unit: "lot",
        qty: 1,
        unitPrice: deliveryCharge,
        taxRate: 18,
        discountPercent: 0,
      },
    ];

    const { calc, taxText } = pdfStyleTaxAnalysis({
      lineItems,
      buyerState: "Gujarat",
      deliveryCharge,
      discountAmount: 0,
      gstAmount: 1890,
      cgstAmount: 945,
      sgstAmount: 945,
      grandTotal: 12390,
    });

    expect(calc.taxable).toBe(10500);
    expect(calc.gstAmount).toBe(1890);
    expect(calc.grandTotal).toBe(12390);
    expect(taxText).toContain("Taxable Amount: 10,500.00");
    expect(taxText).toContain("Freight: 500.00");
    const taxableMentions = taxText.match(/10,500\.00/g) ?? [];
    expect(taxableMentions.length).toBe(1);
  });
});