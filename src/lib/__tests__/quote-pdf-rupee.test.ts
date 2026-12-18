import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderQuotePdf } from "@/lib/pdf/quote-document";
import { PDF_FONT_FAMILY } from "@/lib/pdf/fonts";

const RUPEE = "\u20B9";

function minimalQuotePdfInput() {
  const paymentTerms = `50% advance & 50% on delivery Price ${RUPEE} quoted`;
  return {
    quoteNumber: "Q-TEST-RUPEE",
    createdAt: "17/12/2026",
    status: "DRAFT",
    withGst: false,
    showHsn: false,
    buyerName: "Test Buyer",
    buyerCompany: "Buyer Co",
    buyerEmail: "buyer@example.com",
    buyerPhone: "9000000000",
    buyerState: "Gujarat",
    buyerAddress: "Ahmedabad",
    paymentTerms,
    termsText: `Payment Terms: ${paymentTerms}`,
    introText: "Please find our quotation below.",
    closingText: "Thank you.",
    subtotal: 1000,
    discountAmount: 0,
    gstAmount: 0,
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: 0,
    otherTaxAmount: 0,
    otherTaxLabel: "",
    deliveryCharge: 0,
    grandTotal: 1000,
    company: {
      name: "Seller Pvt Ltd",
      address: "Mumbai, Maharashtra",
      gstin: "27AAAAA0000A1Z5",
      email: "seller@example.com",
      phone: "1000000000",
    },
    lineItems: [
      {
        description: `Widget assembly — unit price ${RUPEE} 1,250 <b>bold</b> "quoted"`,
        qty: 1,
        unit: "nos",
        unitPrice: 1000,
        discountPercent: 0,
        taxRate: 0,
        lineTotal: 1000,
        taxAmount: 0,
        amount: 1000,
      },
    ],
  };
}

describe("quote PDF rupee glyph (KAN-183)", () => {
  it("embeds Unicode font and preserves ₹ in payment terms and line descriptions", async () => {
    const buffer = await renderQuotePdf(minimalQuotePdfInput());

    expect(buffer.length).toBeGreaterThan(1000);
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const pdfLatin = buffer.toString("latin1");
    expect(pdfLatin).not.toMatch(/\/BaseFont\s*\/Helvetica\b/);
    expect(
      pdfLatin.includes(PDF_FONT_FAMILY) ||
        pdfLatin.includes("DejaVuSans") ||
        /FontFile2/.test(pdfLatin)
    ).toBe(true);

    if (existsSync("/usr/bin/pdftotext")) {
      const text = execFileSync("pdftotext", ["-", "-"], {
        input: buffer,
        encoding: "utf8",
      });
      expect(text).toContain(RUPEE);
      expect(text).not.toContain("¹");
    }
  });
});