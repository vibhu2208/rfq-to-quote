import { describe, expect, it } from "vitest";
import { calculateQuoteTotals } from "@/lib/tax";

describe("quote GST rounding (editor + save path)", () => {
  const intra = {
    withGst: true,
    buyerState: "Uttar Pradesh",
    sellerState: "Uttar Pradesh",
    gstMode: "AUTO" as const,
  };

  it("3155 @ 18% intra-state → 283.95 CGST/SGST and ₹3,722.90 grand total", () => {
    const calc = calculateQuoteTotals({
      ...intra,
      lines: [
        { qty: 1, unitPrice: 100.03, taxRate: 18 },
        { qty: 1, unitPrice: 102, taxRate: 18 },
        { qty: 1, unitPrice: 3297.97, taxRate: 18 },
      ],
      discountAmount: 345,
    });
    expect(calc.taxable).toBe(3155);
    expect(calc.cgstAmount).toBe(283.95);
    expect(calc.sgstAmount).toBe(283.95);
    expect(calc.grandTotal).toBe(3722.9);
    expect(calc.gstByRate).toEqual([[18, 567.9]]);
  });

  it("3105 @ 18% → 279.45 each and ₹3,663.90 total", () => {
    const calc = calculateQuoteTotals({
      ...intra,
      lines: [{ qty: 5, unitPrice: 690, taxRate: 18 }],
      discountAmount: 345,
    });
    expect(calc.taxable).toBe(3105);
    expect(calc.cgstAmount).toBe(279.45);
    expect(calc.sgstAmount).toBe(279.45);
    expect(calc.grandTotal).toBe(3663.9);
  });

  it("mixed GST rates sum per-rate buckets", () => {
    const calc = calculateQuoteTotals({
      ...intra,
      lines: [
        { qty: 1, unitPrice: 1000, taxRate: 18 },
        { qty: 1, unitPrice: 1000, taxRate: 12 },
      ],
    });
    expect(calc.cgstAmount).toBe(150);
    expect(calc.sgstAmount).toBe(150);
    expect(calc.gstByRate).toEqual([
      [12, 120],
      [18, 180],
    ]);
  });
});