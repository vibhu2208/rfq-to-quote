import { describe, expect, it } from "vitest";
import {
  quoteFooterNumericBlocksAutosave,
  quoteFooterNumericDraftFromNumber,
  quoteFooterNumericFieldError,
  quoteFooterNumericParsedValue,
} from "@/lib/quote-footer-numeric";

describe("quote footer numeric inputs", () => {
  it("flags negative freight drafts and blocks autosave", () => {
    expect(quoteFooterNumericFieldError("-500")).toBe("Must be 0 or greater");
    expect(
      quoteFooterNumericBlocksAutosave({
        deliveryCharge: "-500",
        otherTaxAmount: "",
      })
    ).toBe(true);
  });

  it("does not coerce negative drafts into positive totals", () => {
    expect(quoteFooterNumericParsedValue("-500", 0)).toBe(0);
    expect(quoteFooterNumericParsedValue("-500", 120)).toBe(120);
  });

  it("accepts cleared, zero, and positive values without leading-zero artifacts", () => {
    expect(quoteFooterNumericFieldError("")).toBeNull();
    expect(quoteFooterNumericFieldError("0")).toBeNull();
    expect(quoteFooterNumericFieldError("500")).toBeNull();
    expect(quoteFooterNumericParsedValue("500", 0)).toBe(500);
    expect(quoteFooterNumericDraftFromNumber(500)).toBe("500");
    expect(quoteFooterNumericBlocksAutosave({
      deliveryCharge: "500",
      otherTaxAmount: "",
    })).toBe(false);
  });
});