import { describe, expect, it } from "vitest";
import {
  resolveQuoteLineQtyInput,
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