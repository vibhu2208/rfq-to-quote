import { describe, expect, it } from "vitest";
import { quoteListDisplayGrandTotal } from "@/lib/quote-list-grand-total";

describe("quoteListDisplayGrandTotal (KAN-232)", () => {
  it("uses line-based grand total when stored column is stale", () => {
    const total = quoteListDisplayGrandTotal({
      grandTotal: 116259.5,
      withGst: true,
      buyerState: "Uttar Pradesh",
      buyerGstin: "",
      gstMode: "AUTO",
      deliveryCharge: 0,
      discountPercent: 0,
      discountAmount: 0,
      otherTaxAmount: 0,
      manualOverrides: {},
      subtotal: 100000,
      gstAmount: 18000,
      lineItems: [
        {
          qty: 10,
          unitPrice: 30000,
          taxRate: 18,
          discountPercent: 0,
          taxInclusive: false,
        },
      ],
    });
    expect(total).toBe(354000);
  });

  it("falls back to stored total when there are no lines", () => {
    expect(
      quoteListDisplayGrandTotal({
        grandTotal: 99,
        withGst: true,
        buyerState: "",
        buyerGstin: "",
        gstMode: "AUTO",
        deliveryCharge: 0,
        discountPercent: 0,
        discountAmount: 0,
        otherTaxAmount: 0,
        manualOverrides: {},
        subtotal: 0,
        gstAmount: 0,
        lineItems: [],
      })
    ).toBe(99);
  });
});