import { describe, expect, it } from "vitest";
import {
  quoteLineDiscountDraftError,
  quoteLineTaxDraftError,
  resolveQuoteLineDiscountInput,
  resolveQuoteLineTaxInput,
  resolveQuoteLineQtyInput,
  sanitizeQuoteLineDiscountDraft,
  sanitizeQuoteLineQtyDraft,
} from "@/lib/quote-line-field-validation";
import { quoteLineQtySchema, quoteLineSellPriceSchema } from "@/lib/quote-line-zod";

describe("resolveQuoteLineQtyInput", () => {
  it("rejects zero and negative quantities", () => {
    expect(resolveQuoteLineQtyInput("0", 2)).toEqual({
      ok: false,
      message: "Quantity must be greater than 0",
    });
    expect(resolveQuoteLineQtyInput("-2", 2)).toEqual({
      ok: false,
      message: "Quantity cannot be negative",
    });
  });

  it("accepts a valid quantity", () => {
    expect(resolveQuoteLineQtyInput("5", 2)).toEqual({ ok: true, value: 5 });
  });
});

describe("quoteLineDiscountDraftError", () => {
  it("flags negative values while typing", () => {
    expect(quoteLineDiscountDraftError("-2")).toBe("Discount cannot be negative");
    expect(quoteLineDiscountDraftError("12")).toBeNull();
  });
});

describe("resolveQuoteLineTaxInput", () => {
  it("rejects negative and over-100 tax rates", () => {
    expect(resolveQuoteLineTaxInput("-1", 18)).toEqual({
      ok: false,
      message: "Tax cannot be negative",
    });
    expect(resolveQuoteLineTaxInput("250", 18)).toEqual({
      ok: false,
      message: "Tax cannot exceed 100%",
    });
  });

  it("accepts a valid tax rate and empty as zero", () => {
    expect(resolveQuoteLineTaxInput("", 18)).toEqual({ ok: true, value: 0 });
    expect(resolveQuoteLineTaxInput("18", 18)).toEqual({ ok: true, value: 18 });
    expect(resolveQuoteLineTaxInput("12.5", 0)).toEqual({
      ok: true,
      value: 12.5,
    });
  });
});

describe("quoteLineTaxDraftError", () => {
  it("flags over-100 values while typing", () => {
    expect(quoteLineTaxDraftError("250")).toBe("Tax cannot exceed 100%");
    expect(quoteLineTaxDraftError("18")).toBeNull();
  });
});

describe("resolveQuoteLineDiscountInput", () => {
  it("rejects negative and over-100 discounts", () => {
    expect(resolveQuoteLineDiscountInput("-1", 0)).toEqual({
      ok: false,
      message: "Discount cannot be negative",
    });
    expect(resolveQuoteLineDiscountInput("150", 0)).toEqual({
      ok: false,
      message: "Discount cannot exceed 100%",
    });
  });

  it("accepts a valid discount and empty as zero", () => {
    expect(resolveQuoteLineDiscountInput("", 5)).toEqual({ ok: true, value: 0 });
    expect(resolveQuoteLineDiscountInput("12.5", 0)).toEqual({
      ok: true,
      value: 12.5,
    });
  });
});

describe("sanitizeQuoteLineDiscountDraft", () => {
  it("allows decimals while typing", () => {
    expect(sanitizeQuoteLineDiscountDraft("12.")).toBe("12.");
    expect(sanitizeQuoteLineDiscountDraft("12a")).toBeNull();
  });

  it("allows a leading minus while typing", () => {
    expect(sanitizeQuoteLineDiscountDraft("-")).toBe("-");
    expect(sanitizeQuoteLineDiscountDraft("-5")).toBe("-5");
  });
});

describe("sanitizeQuoteLineQtyDraft", () => {
  it("keeps a leading minus while typing", () => {
    expect(sanitizeQuoteLineQtyDraft("-2")).toBe("-2");
  });

  it("rejects letters without stripping them into a number", () => {
    expect(sanitizeQuoteLineQtyDraft("2a")).toBeNull();
  });
});

describe("quote line zod guards for PATCH", () => {
  it("rejects non-positive qty and negative sell price with clear messages", () => {
    expect(quoteLineQtySchema.safeParse(0).success).toBe(false);
    expect(quoteLineQtySchema.safeParse(-1).error?.issues[0]?.message).toMatch(
      /greater than 0/i
    );
    expect(quoteLineSellPriceSchema.safeParse(-1).error?.issues[0]?.message).toBe(
      "Sell price cannot be negative"
    );
  });
});