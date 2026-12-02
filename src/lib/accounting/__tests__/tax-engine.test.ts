import { describe, expect, it } from "vitest";
import { calculateDocumentTotals } from "@/lib/accounting/tax-engine";

describe("calculateDocumentTotals", () => {
  it("applies CGST/SGST for intra-state supply", () => {
    const result = calculateDocumentTotals({
      lines: [{ qty: 2, unitPrice: 500, taxRate: 18 }],
      sellerStateCode: "29",
      placeOfSupplyCode: "29",
      withGst: true,
    });

    expect(result.gstSplit).toBe("CGST_SGST");
    expect(result.subtotal).toBe(1000);
    expect(result.taxable).toBe(1000);
    expect(result.gstAmount).toBe(180);
    expect(result.cgstAmount).toBe(90);
    expect(result.sgstAmount).toBe(90);
    expect(result.igstAmount).toBe(0);
    expect(result.grandTotal).toBe(1180);
  });

  it("applies IGST for inter-state supply", () => {
    const result = calculateDocumentTotals({
      lines: [{ qty: 1, unitPrice: 1000, taxRate: 18 }],
      sellerStateCode: "29",
      placeOfSupplyCode: "27",
      withGst: true,
    });

    expect(result.gstSplit).toBe("IGST");
    expect(result.gstAmount).toBe(180);
    expect(result.cgstAmount).toBe(0);
    expect(result.sgstAmount).toBe(0);
    expect(result.igstAmount).toBe(180);
    expect(result.grandTotal).toBe(1180);
  });

  it("allocates header discount proportionally across lines", () => {
    const result = calculateDocumentTotals({
      lines: [
        { qty: 1, unitPrice: 600, taxRate: 18 },
        { qty: 1, unitPrice: 400, taxRate: 18 },
      ],
      sellerStateCode: "29",
      placeOfSupplyCode: "29",
      withGst: true,
      headerDiscountAmount: 100,
    });

    expect(result.subtotal).toBe(1000);
    expect(result.discountAmount).toBe(100);
    expect(result.taxable).toBe(900);
    expect(result.gstAmount).toBe(162);
    expect(result.grandTotal).toBe(1062);
  });

  it("taxes freight when freightTaxable is true", () => {
    const result = calculateDocumentTotals({
      lines: [{ qty: 1, unitPrice: 1000, taxRate: 18 }],
      sellerStateCode: "29",
      placeOfSupplyCode: "29",
      withGst: true,
      freightAmount: 100,
      freightTaxable: true,
      freightTaxRate: 18,
    });

    expect(result.freightAmount).toBe(100);
    expect(result.freightTaxAmount).toBe(18);
    expect(result.gstAmount).toBe(198);
    expect(result.cgstAmount).toBe(99);
    expect(result.sgstAmount).toBe(99);
    expect(result.grandTotal).toBe(1298);
  });

  it("splits CGST and SGST equally from taxable at half rate each", () => {
    const result = calculateDocumentTotals({
      lines: [{ qty: 1, unitPrice: 3155, taxRate: 18 }],
      sellerStateCode: "29",
      placeOfSupplyCode: "29",
      withGst: true,
    });
    expect(result.cgstAmount).toBe(283.95);
    expect(result.sgstAmount).toBe(283.95);
    expect(result.gstAmount).toBe(567.9);
    expect(result.grandTotal).toBe(3722.9);
  });

  it("aggregates GST by rate after pro-rata flat discount (3155 @ 18%)", () => {
    const result = calculateDocumentTotals({
      lines: [
        { qty: 1, unitPrice: 100.03, taxRate: 18 },
        { qty: 1, unitPrice: 102, taxRate: 18 },
        { qty: 1, unitPrice: 3297.97, taxRate: 18 },
      ],
      sellerStateCode: "09",
      placeOfSupplyCode: "09",
      withGst: true,
      headerDiscountAmount: 345,
    });
    expect(result.subtotal).toBe(3500);
    expect(result.taxable).toBe(3155);
    expect(result.cgstAmount).toBe(283.95);
    expect(result.sgstAmount).toBe(283.95);
    expect(result.gstAmount).toBe(567.9);
    expect(result.grandTotal).toBe(3722.9);
  });

  it("aggregates GST at 3105 taxable (qty-style subtotal 3450 − 345)", () => {
    const result = calculateDocumentTotals({
      lines: [{ qty: 5, unitPrice: 690, taxRate: 18 }],
      sellerStateCode: "09",
      placeOfSupplyCode: "09",
      withGst: true,
      headerDiscountAmount: 345,
    });
    expect(result.taxable).toBe(3105);
    expect(result.cgstAmount).toBe(279.45);
    expect(result.sgstAmount).toBe(279.45);
    expect(result.grandTotal).toBe(3663.9);
  });

  it("computes each rate bucket once for mixed GST rates", () => {
    const result = calculateDocumentTotals({
      lines: [
        { qty: 1, unitPrice: 1000, taxRate: 18 },
        { qty: 1, unitPrice: 1000, taxRate: 12 },
      ],
      sellerStateCode: "29",
      placeOfSupplyCode: "29",
      withGst: true,
    });
    expect(result.cgstAmount).toBe(150);
    expect(result.sgstAmount).toBe(150);
    expect(result.gstAmount).toBe(300);
    expect(result.gstByRate).toEqual([
      [12, 120],
      [18, 180],
    ]);
  });

  it("allocates uneven three-line flat discount without CGST/SGST drift", () => {
    const result = calculateDocumentTotals({
      lines: [
        { qty: 1, unitPrice: 1333.33, taxRate: 18 },
        { qty: 1, unitPrice: 1083.33, taxRate: 18 },
        { qty: 1, unitPrice: 1083.34, taxRate: 18 },
      ],
      sellerStateCode: "09",
      placeOfSupplyCode: "09",
      withGst: true,
      headerDiscountAmount: 345,
    });
    expect(result.taxable).toBe(3155);
    expect(result.cgstAmount).toBe(283.95);
    expect(result.sgstAmount).toBe(283.95);
    expect(result.grandTotal).toBe(3722.9);
  });

  it("excludes freight tax when freightTaxable is false", () => {
    const result = calculateDocumentTotals({
      lines: [{ qty: 1, unitPrice: 1000, taxRate: 18 }],
      sellerStateCode: "29",
      placeOfSupplyCode: "29",
      withGst: true,
      freightAmount: 100,
      freightTaxable: false,
    });

    expect(result.freightTaxAmount).toBe(0);
    expect(result.gstAmount).toBe(180);
    expect(result.grandTotal).toBe(1280);
  });
});
