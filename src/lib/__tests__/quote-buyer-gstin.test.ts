import { describe, expect, it } from "vitest";
import { isBuyerGstinSameAsSeller } from "@/lib/quote-buyer-gstin";

describe("isBuyerGstinSameAsSeller", () => {
  const seller = "09AANPA0445N1ZK";

  it("matches case-insitively with surrounding whitespace", () => {
    expect(isBuyerGstinSameAsSeller(" 09aanpa0445n1zk ", seller)).toBe(true);
  });

  it("returns false when GSTINs differ", () => {
    expect(isBuyerGstinSameAsSeller("27AAAAA0000A1Z5", seller)).toBe(false);
  });

  it("returns false when buyer GSTIN is empty", () => {
    expect(isBuyerGstinSameAsSeller("", seller)).toBe(false);
    expect(isBuyerGstinSameAsSeller(null, seller)).toBe(false);
  });

  it("returns false when seller GSTIN is empty", () => {
    expect(isBuyerGstinSameAsSeller(seller, "")).toBe(false);
    expect(isBuyerGstinSameAsSeller(seller, undefined)).toBe(false);
  });
});