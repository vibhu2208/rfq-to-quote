import { describe, expect, it } from "vitest";
import { collectReadinessGaps } from "@/lib/quote-readiness";

describe("readiness gap Line N prefixes", () => {
  const buyerOk = {
    buyerCompany: "Acme",
    buyerAddress: "1 Road",
    buyerState: "UP",
  };

  it("prefixes per-line gaps when multiple lines share the same description", () => {
    const shared = "Cat6 patch cable 2 m, qty 10";
    const gaps = collectReadinessGaps({
      ...buyerOk,
      lines: [
        {
          name: shared,
          unitPrice: 100,
          hsnCode: "8544",
          qty: 10,
          unit: "pcs",
        },
        {
          name: shared,
          unitPrice: 0,
          hsnCode: "8544",
          qty: 1.5,
          unit: "pcs",
        },
      ],
    });
    const priceGap = gaps.find((g) => g.id === "price-1");
    const fractional = gaps.find((g) => g.id === "fractional-discrete-qty-1");
    expect(priceGap?.message).toBe(
      `Line 2: ${shared} has no sell price`
    );
    expect(fractional?.message).toBe(
      `Line 2: ${shared} has fractional quantity 1.5 pcs on a count unit`
    );
  });

  it("leaves quote-level gaps unprefixed", () => {
    const gaps = collectReadinessGaps({
      buyerCompany: "",
      buyerAddress: "",
      buyerState: "",
      validityMissing: true,
      lines: [{ name: "Cable", unitPrice: 100, hsnCode: "8544" }],
    });
    expect(gaps.some((g) => g.message.startsWith("Buyer details"))).toBe(
      true
    );
    expect(gaps.find((g) => g.id === "validity")?.message).toBe(
      "Quote validity is not specified"
    );
    expect(
      gaps.filter((g) => g.message.startsWith("Line ")).every((g) => g.lineIndex != null)
    ).toBe(true);
  });

  it("does not double-prefix messages that already include Line N:", () => {
    const gaps = collectReadinessGaps({
      ...buyerOk,
      lines: [
        {
          name: "Line 1: Custom label",
          unitPrice: 0,
          hsnCode: "8544",
        },
      ],
    });
    const priceGap = gaps.find((g) => g.id === "price-0");
    expect(priceGap?.message).toBe("Line 1: Custom label has no sell price");
    expect(priceGap?.message.match(/^Line \d+:/g)).toHaveLength(1);
  });
});