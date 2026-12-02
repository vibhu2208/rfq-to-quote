/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { QuotePreviewModal } from "@/components/quote-preview";
import { calculateQuoteTotals } from "@/lib/tax";

const calc = calculateQuoteTotals({
  lines: [{ qty: 1, unitPrice: 100, taxRate: 0, discountPercent: 0 }],
  withGst: false,
  buyerState: "Uttar Pradesh",
  sellerState: "Uttar Pradesh",
  gstMode: "AUTO",
  deliveryCharge: 0,
  discountPercent: 0,
  discountAmount: 0,
  otherTaxAmount: 0,
  overrides: {},
});

describe("QuotePreviewModal footer", () => {
  it("dedupes duplicated PH segments in the contact footer line", () => {
    render(
      <QuotePreviewModal
        open
        onClose={() => {}}
        quoteNumber="Q-TEST"
        company={{
          name: "Transoft",
          address: "Agra | PH: 0562-4004458 | PH: 0562-4004458",
          gstin: "",
          email: "",
          phone: "PH: 0562-4004458",
          mobile: "+91 9837066344",
        }}
        buyer={{
          name: "Buyer",
          company: "Co",
          email: "",
          phone: "",
          state: "Uttar Pradesh",
          address: "",
          gstin: "",
        }}
        withGst={false}
        otherTaxLabel=""
        lineItems={[
          {
            key: "l1",
            description: "Item",
            qty: 1,
            unit: "NOS",
            unitPrice: 100,
            taxRate: 0,
          },
        ]}
        calc={calc}
      />
    );

    const footer = screen.getByTestId("quote-preview-contact-line1");
    expect(footer.textContent).toBe(
      "Address: Agra | PH: 0562-4004458 | Mobile: +91 9837066344"
    );
  });
});