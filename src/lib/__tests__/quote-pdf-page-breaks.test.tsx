import React from "react";
import { describe, expect, it } from "vitest";
import { QuoteDocument, renderQuotePdf, type QuotePdfData } from "@/lib/pdf/quote-document";

function elementTextContent(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(elementTextContent).join("");
  if (!React.isValidElement(node)) return "";
  return React.Children.toArray((node.props as { children?: React.ReactNode }).children)
    .map(elementTextContent)
    .join("");
}

function hasWrapFalseBundle(root: React.ReactElement, snippets: string[]): boolean {
  let found = false;
  const walk = (node: React.ReactNode) => {
    if (!React.isValidElement(node)) return;
    const props = node.props as { wrap?: boolean; children?: React.ReactNode };
    if (props.wrap === false) {
      const text = elementTextContent(node);
      if (snippets.every((snippet) => text.includes(snippet))) {
        found = true;
        return;
      }
    }
    React.Children.forEach(props.children, walk);
  };
  walk(root);
  return found;
}

function minimalQuotePdfData(overrides?: Partial<QuotePdfData>): QuotePdfData {
  return {
    quoteNumber: "Q-TEST-PAGE-BREAKS",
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
    paymentTerms: "Against Delivery",
    termsText: "Payment Terms: Against Delivery\nPrices are ex-works.",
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

function renderQuoteDocumentTree(data: QuotePdfData): React.ReactElement {
  return QuoteDocument({ data });
}

describe("quote PDF page-break guards (KAN-203)", () => {
  it("keeps totals, grand total, and tax analysis in one non-wrapping block", () => {
    const tree = renderQuoteDocumentTree(minimalQuotePdfData());
    expect(
      hasWrapFalseBundle(tree, ["Tax Analysis", "Grand total", "Amount in Words", "Total"])
    ).toBe(true);
  });

  it("keeps Terms & Conditions heading with opening term lines in one non-wrapping block", () => {
    const tree = renderQuoteDocumentTree(minimalQuotePdfData());
    expect(
      hasWrapFalseBundle(tree, ["Terms & Conditions:", "Payment Terms: Against Delivery"])
    ).toBe(true);
  });

  it("keeps closing paragraph, sign-off, and signature block in one non-wrapping block", () => {
    const tree = renderQuoteDocumentTree(minimalQuotePdfData());
    expect(
      hasWrapFalseBundle(tree, [
        "Should you require",
        "With thanks and best regards,",
        "Yours sincerely",
        "Gopal Agrawal",
      ])
    ).toBe(true);
  });

  it("renders a valid PDF buffer", async () => {
    const buffer = await renderQuotePdf(minimalQuotePdfData());
    expect(buffer.length).toBeGreaterThan(1000);
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });

  it("omits empty payment, validity, and delivery lines", () => {
    const tree = renderQuoteDocumentTree(
      minimalQuotePdfData({
        paymentTerms: "",
        termsText:
          "Payment Terms: \nValidity: Not specified\nDelivery: Not specified\nPrices are ex-works.",
      })
    );
    const text = elementTextContent(tree);
    expect(text).toContain("Prices are ex-works.");
    expect(text).not.toContain("Payment Terms:");
    expect(text).not.toContain("Validity:");
    expect(text).not.toContain("Delivery:");
    expect(text).not.toContain("Not specified");
  });
});