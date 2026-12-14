import { describe, expect, it } from "vitest";
import {
  formatLeadPhoneDisplay,
  leadPhoneFieldError,
  splitPhoneSegments,
  vendorPhoneFieldError,
} from "@/lib/lead-phone";
import { quoteLineQtySchema, quoteLineSellPriceSchema } from "@/lib/quote-line-zod";

describe("formatLeadPhoneDisplay", () => {
  it("returns null for empty, punctuation-only, and N/A placeholders", () => {
    for (const v of [".", "-", "—", "--", "N/A", "n/a", "", null, "   ", ".  "]) {
      expect(formatLeadPhoneDisplay(v)).toBeNull();
    }
  });

  it("returns trimmed display text for real numbers", () => {
    expect(formatLeadPhoneDisplay("9999900000")).toBe("9999900000");
    expect(formatLeadPhoneDisplay("  +91 98765 43210  ")).toBe("+91 98765 43210");
  });
});

describe("leadPhoneFieldError", () => {
  it("allows empty optional phone", () => {
    expect(leadPhoneFieldError("")).toBeNull();
    expect(leadPhoneFieldError("   ")).toBeNull();
  });

  it("accepts digits with +, spaces, and dashes when length is 7–15", () => {
    expect(leadPhoneFieldError("+91 98765-43210")).toBeNull();
    expect(leadPhoneFieldError("1234567")).toBeNull();
  });

  it("rejects letters and junk", () => {
    expect(leadPhoneFieldError("12ab")).toMatch(/digits/i);
    expect(leadPhoneFieldError("call me")).toMatch(/digits/i);
  });

  it("rejects too few or too many digits", () => {
    expect(leadPhoneFieldError("123456")).toMatch(/7–15/);
    expect(leadPhoneFieldError("+1 234 567 890 1234 56")).toMatch(/7–15/);
  });
});

describe("vendorPhoneFieldError", () => {
  it("requires 10–15 digits", () => {
    expect(vendorPhoneFieldError("123456789")).toMatch(/10–15/);
    expect(vendorPhoneFieldError("+919876543210")).toBeNull();
  });

  it("accepts slash- and comma-separated Indian multi-phone strings", () => {
    expect(vendorPhoneFieldError("9350018200/9311663813")).toBeNull();
    expect(vendorPhoneFieldError("9350018200, 9311663813")).toBeNull();
    expect(vendorPhoneFieldError("(935) 001-8200/9311663813")).toBeNull();
  });

  it("rejects multi-phone when any segment is invalid", () => {
    expect(vendorPhoneFieldError("9350018200/bad")).toMatch(/digits/i);
    expect(vendorPhoneFieldError("9350018200/123")).toMatch(/10–15/);
  });
});

describe("splitPhoneSegments", () => {
  it("splits on slash and comma", () => {
    expect(splitPhoneSegments("9350018200/9311663813")).toEqual([
      "9350018200",
      "9311663813",
    ]);
    expect(splitPhoneSegments("a, b")).toEqual(["a", "b"]);
  });
});

describe("quote line zod guards", () => {
  it("requires qty greater than 0 and caps at one million", () => {
    expect(quoteLineQtySchema.safeParse(0).success).toBe(false);
    expect(quoteLineQtySchema.safeParse(1).success).toBe(true);
    expect(quoteLineQtySchema.safeParse(1_000_001).success).toBe(false);
    expect(quoteLineQtySchema.safeParse(1_000_000).success).toBe(true);
  });

  it("rejects sell price above ten million INR", () => {
    expect(quoteLineSellPriceSchema.safeParse(10_000_001).success).toBe(false);
    expect(quoteLineSellPriceSchema.safeParse(10_000_000).success).toBe(true);
    expect(quoteLineSellPriceSchema.safeParse(-1).success).toBe(false);
  });
});