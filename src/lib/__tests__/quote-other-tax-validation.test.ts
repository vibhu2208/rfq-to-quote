import { describe, expect, it } from "vitest";
import {
  quoteOtherTaxBlocksSave,
  quoteOtherTaxLabelError,
} from "@/lib/quote-other-tax-validation";

describe("quoteOtherTaxLabelError (KAN-334)", () => {
  it("allows zero amount with blank label", () => {
    expect(quoteOtherTaxLabelError(0, "")).toBeNull();
    expect(quoteOtherTaxBlocksSave(0, "")).toBe(false);
  });

  it("requires a label when amount is positive", () => {
    expect(quoteOtherTaxLabelError(50, "")).toMatch(/label/i);
    expect(quoteOtherTaxLabelError(50, "   ")).toMatch(/label/i);
    expect(quoteOtherTaxBlocksSave(50, "")).toBe(true);
  });

  it("accepts non-zero amount with a trimmed label", () => {
    expect(quoteOtherTaxLabelError(12.5, "  TCS  ")).toBeNull();
    expect(quoteOtherTaxBlocksSave(12.5, "TCS")).toBe(false);
  });
});