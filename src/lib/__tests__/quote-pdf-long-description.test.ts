import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderQuotePdf, type QuotePdfData } from "@/lib/pdf/quote-document";

async function extractPdfText(buffer: Buffer): Promise<string> {
  if (existsSync("/usr/bin/pdftotext")) {
    return execFileSync("pdftotext", ["-", "-"], {
      input: buffer,
      encoding: "utf8",
    });
  }
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await getDocument({ data: new Uint8Array(buffer) }).promise;
  let out = "";
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    out += content.items.map((it) => ("str" in it ? it.str : "")).join("");
  }
  return out;
}

function minimalQuote(baseDescription: string): QuotePdfData {
  return {
    quoteNumber: "Q-TEST-LONG-DESC",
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
    subtotal: 100,
    discountAmount: 0,
    gstAmount: 0,
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: 0,
    otherTaxLabel: "",
    deliveryCharge: 0,
    grandTotal: 100,
    company: {
      name: "Seller Pvt Ltd",
      address: "Mumbai",
      gstin: "27AAAAA0000A1Z5",
      email: "seller@example.com",
      phone: "1000000000",
    },
    lineItems: [
      {
        description: baseDescription,
        qty: 1,
        unit: "nos",
        unitPrice: 100,
        discountPercent: 0,
        taxRate: 0,
        lineTotal: 100,
        taxAmount: 0,
        amount: 100,
      },
    ],
  };
}

function countChar(text: string, ch: string) {
  return [...text].filter((c) => c === ch).length;
}

describe("quote PDF long line descriptions (KAN-260)", () => {
  it("preserves a 320-character unbroken description across wrapped lines", async () => {
    const description = "D".repeat(320);
    const buffer = await renderQuotePdf(minimalQuote(description));
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const text = await extractPdfText(buffer);
    expect(countChar(text, "D")).toBeGreaterThanOrEqual(320);
    expect(text).toContain(description.slice(0, 40));
    expect(text).toContain(description.slice(-40));
  });

  it("preserves a 320-character multi-word description across wrapped lines", async () => {
    const description = "specification detail ".repeat(16).trim();
    expect(description.length).toBeGreaterThanOrEqual(300);

    const buffer = await renderQuotePdf(minimalQuote(description));
    const text = await extractPdfText(buffer);

    const normalized = text.replace(/\s+/g, " ");
    expect(normalized).toContain("specification detail");
    expect((normalized.match(/specification/g) || []).length).toBeGreaterThanOrEqual(16);
  });
});