/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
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

const longUnbroken = "A".repeat(320);

describe("QuotePreviewModal buyer block wrapping", () => {
  it("applies break-words and overflow-wrap anywhere on long buyer company and address", () => {
    render(
      <QuotePreviewModal
        open
        onClose={() => {}}
        quoteNumber="Q-WRAP"
        company={{
          name: "Seller",
          address: "",
          gstin: "",
          email: "",
          phone: "",
        }}
        buyer={{
          name: "Contact",
          company: longUnbroken,
          email: "buyer@example.com",
          phone: "",
          state: "Uttar Pradesh",
          address: longUnbroken,
          gstin: "09ABCDE1234F1Z5",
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

    const block = screen.getByTestId("quote-preview-buyer-block");
    expect(block.className).toMatch(/break-words/);
    expect(block.className).toMatch(/overflow-wrap:anywhere/);

    const longLines = screen.getAllByText(longUnbroken);
    expect(longLines.length).toBeGreaterThanOrEqual(1);
    for (const el of longLines) {
      expect(el.className).toMatch(/break-words/);
      expect(el.className).toMatch(/overflow-wrap:anywhere/);
    }

    cleanup();
  });
});