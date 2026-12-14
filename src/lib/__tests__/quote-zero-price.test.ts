import { describe, expect, it } from "vitest";
import {
  confirmZeroPricedExport,
  zeroPricedExportMessage,
  zeroPricedQuoteLines,
  zeroPricedQuotePreviewLineNumbers,
  zeroPricedQuotePreviewWarningMessage,
} from "@/lib/quote-zero-price";

describe("zeroPricedQuoteLines", () => {
  it("flags named lines whose net rate is zero and ignores blank placeholders", () => {
    expect(
      zeroPricedQuoteLines([
        { aliasName: "Access point", qty: 1, unitPrice: 0 },
        { aliasName: "Switch", qty: 2, unitPrice: 4500, discountPercent: 0 },
        { description: "", qty: 1, unitPrice: 0 },
        { aliasName: "Monitor", qty: 1, unitPrice: 1000, discountPercent: 100 },
        { aliasName: "   ", description: "Patch lead", qty: 2, unitPrice: 0 },
      ])
    ).toEqual([
      { name: "Line 1: Access point" },
      { name: "Line 4: Monitor" },
      { name: "Line 5: Patch lead" },
    ]);
  });

  it("does not confirm when every named line has a rate", () => {
    const ask = () => {
      throw new Error("should not ask");
    };
    expect(
      confirmZeroPricedExport([{ aliasName: "Switch", qty: 1, unitPrice: 10 }], ask)
    ).toBe(true);
  });

  it("lets the user continue or cancel a zero-priced export", () => {
    const lines = [{ aliasName: "Access point", qty: 1, unitPrice: 0 }];
    expect(zeroPricedExportMessage(zeroPricedQuoteLines(lines))).toContain(
      "Zero rates are allowed"
    );
    expect(confirmZeroPricedExport(lines, () => true)).toBe(true);
    expect(confirmZeroPricedExport(lines, () => false)).toBe(false);
  });
});

describe("zeroPricedQuotePreviewWarningMessage", () => {
  it("returns line numbers excluding freight and blank rows", () => {
    const lines = [
      { key: "1", aliasName: "Switch", description: "", qty: 1, unitPrice: 100 },
      { key: "2", aliasName: "AP", description: "", qty: 1, unitPrice: 0 },
      { key: "__freight__", description: "Freight / forwarding charges", unit: "lot", qty: 1, unitPrice: 500 },
    ];
    expect(zeroPricedQuotePreviewLineNumbers(lines)).toEqual([2]);
  });

  it("formats single and multiple line warnings", () => {
    expect(
      zeroPricedQuotePreviewWarningMessage([
        { aliasName: "One", qty: 1, unitPrice: 0 },
      ])
    ).toBe("Line 1 has ₹0 unit price — verify pricing before sending");

    expect(
      zeroPricedQuotePreviewWarningMessage([
        { aliasName: "One", qty: 1, unitPrice: 10 },
        { aliasName: "Two", qty: 1, unitPrice: 0 },
        { aliasName: "Three", qty: 1, unitPrice: 0 },
      ])
    ).toBe("Lines 2, 3 have ₹0 unit price — verify pricing before sending");

    expect(
      zeroPricedQuotePreviewWarningMessage([
        { aliasName: "One", qty: 1, unitPrice: 0 },
        { aliasName: "Two", qty: 1, unitPrice: 0 },
        { aliasName: "Three", qty: 1, unitPrice: 0 },
      ])
    ).toBe("Lines 1, 2, and 3 have ₹0 unit price — verify pricing before sending");
  });

  it("returns null when every priced line has a rate", () => {
    expect(
      zeroPricedQuotePreviewWarningMessage([
        { aliasName: "Switch", qty: 1, unitPrice: 4500 },
      ])
    ).toBeNull();
  });
});
