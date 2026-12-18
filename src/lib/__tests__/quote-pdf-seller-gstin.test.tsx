import React from "react";
import { describe, expect, it } from "vitest";
import { QuoteDocument, type QuotePdfData } from "@/lib/pdf/quote-document";

function elementTextContent(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(elementTextContent).join("");
  if (!React.isValidElement(node)) return "";
  return React.Children.toArray((node.props as { children?: React.ReactNode }).children)
    .map(elementTextContent)
    .join("");
}

function minimalQuotePdfData(overrides?: Partial<QuotePdfData>): QuotePdfData {
  return {
    quoteNumber: "Q-TEST-GSTIN",
    createdAt: "18/12/2026",
    status: "DRAFT",
    withGst: true,
    showHsn: false,
    buyerName: "Test Buyer",
    buyerCompany: "Buyer Co",
    buyerEmail: "buyer@example.com",
    buyerPhone: "9000000000",
    buyerState: "Gujarat",
    buyerAddress: "Ahmedabad",
    buyerGstin: "24AAAAA0000A1Z5",
    paymentTerms: "Against Delivery",
    termsText: "Payment Terms: Against Delivery",
    subtotal: 1000,
    discountAmount: 0,
    gstAmount: 180,
    cgstAmount: 90,
    sgstAmount: 90,
    igstAmount: 0,
    otherTaxAmount: 0,
    otherTaxLabel: "",
    deliveryCharge: 0,
    grandTotal: 1180,
    company: {
      name: "Seller Pvt Ltd",
      address: "Mumbai, Maharashtra",
      gstin: "27AAAAA0000A1Z5",
      email: "seller@example.com",
      phone: "1000000000",
    },
    lineItems: [
      {
        description: "Widget",
        qty: 1,
        unit: "nos",
        unitPrice: 1000,
        discountPercent: 0,
        taxRate: 18,
        lineTotal: 1000,
        taxAmount: 180,
        amount: 1180,
      },
    ],
    ...overrides,
  };
}

describe("quote PDF seller GSTIN label", () => {
  it("shows GSTIN only, matching the preview header", () => {
    const text = elementTextContent(QuoteDocument({ data: minimalQuotePdfData() }));

    expect(text).toContain("GSTIN: 27AAAAA0000A1Z5");
    expect(text).not.toContain("Seller GSTIN");
    expect(text).toContain("Buyer GSTIN: 24AAAAA0000A1Z5");
  });
});
