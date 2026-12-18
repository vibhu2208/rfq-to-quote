import { describe, expect, it } from "vitest";
import { BUYER_GSTIN_MATCHES_SELLER_MESSAGE } from "@/lib/quote-buyer-gstin";
import { collectReadinessGaps } from "@/lib/quote-readiness";

describe("collectReadinessGaps validity", () => {
  it("does not flag missing validity for ready-to-send", () => {
    const gaps = collectReadinessGaps({
      buyerCompany: "Acme",
      buyerAddress: "1 Main St",
      buyerState: "Delhi",
      validityMissing: true,
      validity: "",
      lines: [
        {
          name: "Cable",
          unitPrice: 100,
          hsnCode: "8544",
          qty: 1,
          unit: "pcs",
        },
      ],
    });
    expect(gaps.some((g) => g.id === "validity")).toBe(false);
  });
});

describe("collectReadinessGaps buyer GSTIN", () => {
  const readyQuoteBase = {
    buyerCompany: "Acme",
    buyerAddress: "1 Main St",
    buyerState: "Delhi",
    lines: [
      {
        name: "Cable",
        unitPrice: 100,
        hsnCode: "8544",
        qty: 1,
        unit: "pcs",
      },
    ],
  };

  it("flags buyer GSTIN matching seller GSTIN", () => {
    const gaps = collectReadinessGaps({
      ...readyQuoteBase,
      buyerGstin: "09aanpa0445n1zk",
      sellerGstin: "09AANPA0445N1ZK",
    });
    const gstGap = gaps.find((g) => g.id === "buyer-gstin-matches-seller");
    expect(gstGap).toBeDefined();
    expect(gstGap?.message).toBe(BUYER_GSTIN_MATCHES_SELLER_MESSAGE);
    expect(gstGap?.fix).toBe("buyer");
  });

  it("does not flag when buyer GSTIN is empty", () => {
    const gaps = collectReadinessGaps({
      ...readyQuoteBase,
      buyerGstin: "  ",
      sellerGstin: "09AANPA0445N1ZK",
    });
    expect(gaps.some((g) => g.id === "buyer-gstin-matches-seller")).toBe(false);
  });

  it("does not flag when seller GSTIN is empty", () => {
    const gaps = collectReadinessGaps({
      ...readyQuoteBase,
      buyerGstin: "09AANPA0445N1ZK",
      sellerGstin: null,
    });
    expect(gaps.some((g) => g.id === "buyer-gstin-matches-seller")).toBe(false);
  });

  it("does not flag when GSTINs differ after normalization", () => {
    const gaps = collectReadinessGaps({
      ...readyQuoteBase,
      buyerGstin: "27AAAAA0000A1Z5",
      sellerGstin: "09AANPA0445N1ZK",
    });
    expect(gaps.some((g) => g.id === "buyer-gstin-matches-seller")).toBe(false);
  });
});