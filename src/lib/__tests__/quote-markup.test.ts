import { describe, expect, it } from "vitest";
import {
  applyMarkupPercentToLines,
  costSubtotal,
  headerMarkupAmount,
  lineMarginNet,
  markedUpUnitPrice,
  markupBasePrice,
  quoteAppliedMarkupAmount,
  quoteMarginVsCost,
  quoteMarkupAmountOnCostedLines,
  restoreSellPricesAfterMarkup,
  snapshotPreMarkupSellPrices,
} from "@/lib/quote-markup";
import { lineSubtotal } from "@/lib/quote-discount";

describe("markupBasePrice", () => {
  it("prefers vendor cost and does not treat missing cost as sell", () => {
    expect(markupBasePrice({ qty: 1, unitPrice: 120, costPrice: 100 })).toBe(100);
    expect(markupBasePrice({ qty: 1, unitPrice: 120, costPrice: null })).toBeNull();
    expect(markupBasePrice({ qty: 1, unitPrice: 120, costPrice: 0 })).toBe(0);
    expect(
      markupBasePrice(
        { qty: 1, unitPrice: 120, costPrice: null },
        { allowSellFallback: true }
      )
    ).toBe(120);
  });
});

describe("applyMarkupPercentToLines", () => {
  it("marks up each sell price from cost so the subtotal matches", () => {
    const lines = [
      { id: "a", qty: 1, unitPrice: 100, costPrice: 100 },
      { id: "b", qty: 1, unitPrice: 200, costPrice: 200 },
    ];
    const next = applyMarkupPercentToLines(lines, 10);
    expect(costSubtotal(lines)).toBe(300);
    expect(headerMarkupAmount(300, 10)).toBe(30);
    expect(lineSubtotal(next)).toBe(330);
    expect(next[0].unitPrice).toBe(110);
    expect(next[1].unitPrice).toBe(220);
    expect(next[0].costPrice).toBe(100);
  });

  it("does not claw an uncosted sell price back from a costed line", () => {
    const lines = [
      { qty: 1, unitPrice: 100, costPrice: 100 },
      { qty: 1, unitPrice: 50, costPrice: null },
    ];
    const next = applyMarkupPercentToLines(lines, 10);
    expect(next[0].unitPrice).toBe(110);
    expect(next[1].unitPrice).toBe(50);
  });

  it("leaves sell unchanged when cost is missing", () => {
    const lines = [{ key: "x", qty: 2, unitPrice: 50, costPrice: null }];
    const next = applyMarkupPercentToLines(lines, 20);
    expect(next[0].unitPrice).toBe(50);
    expect(costSubtotal(lines)).toBe(0);
  });

  it("uses sell as the base only when the caller explicitly allows it", () => {
    const lines = [{ key: "x", qty: 2, unitPrice: 50, costPrice: null }];
    const next = applyMarkupPercentToLines(lines, 20, { allowSellFallback: true });
    expect(next[0].unitPrice).toBe(60);
    expect(lineSubtotal(next)).toBe(120);
  });

  it("does not change lines that already have a discount percent field", () => {
    const lines = [
      { qty: 1, unitPrice: 100, costPrice: 80, discountPercent: 5 },
    ];
    const next = applyMarkupPercentToLines(lines, 10);
    expect(next[0].discountPercent).toBe(5);
    expect(next[0].unitPrice).toBe(88);
  });

  it("0% restores sell prices to the cost base", () => {
    const lines = [{ qty: 1, unitPrice: 150, costPrice: 100 }];
    const next = applyMarkupPercentToLines(lines, 0);
    expect(next[0].unitPrice).toBe(100);
  });
});

describe("apply then clear markup session", () => {
  it("restores exact pre-markup sell prices after 20% markup", () => {
    const lines = [
      { key: "l1", qty: 1, unitPrice: 1100, costPrice: 750 },
      { key: "l2", qty: 1, unitPrice: 4500, costPrice: 3200 },
      { key: "l3", qty: 1, unitPrice: 6800, costPrice: 5200 },
    ];
    const snap = snapshotPreMarkupSellPrices(lines);
    const marked = applyMarkupPercentToLines(lines, 20);
    expect(marked[0].unitPrice).toBe(900);
    expect(marked[1].unitPrice).toBe(3840);
    expect(marked[2].unitPrice).toBe(6240);
    const cleared = restoreSellPricesAfterMarkup(marked, snap);
    expect(cleared.map((l) => l.unitPrice)).toEqual([1100, 4500, 6800]);
  });
});

describe("lineMarginNet", () => {
  it("reflects line discount percent including deep discounts below cost", () => {
    const noDiscount = lineMarginNet(100, 0, 60);
    expect(noDiscount.missing).toBe(false);
    if (!noDiscount.missing) {
      expect(noDiscount.amount).toBe(40);
    }

    const quarterOff = lineMarginNet(100, 12.5, 60);
    expect(quarterOff.missing).toBe(false);
    if (!quarterOff.missing) {
      expect(quarterOff.amount).toBe(27.5);
    }

    const thirdOff = lineMarginNet(100, 33.333, 40);
    expect(thirdOff.missing).toBe(false);
    if (!thirdOff.missing) {
      expect(thirdOff.amount).toBe(26.67);
    }

    const nearlyFree = lineMarginNet(100, 99.99, 50);
    expect(nearlyFree.missing).toBe(false);
    if (!nearlyFree.missing) {
      expect(nearlyFree.amount).toBe(-49.99);
      expect(nearlyFree.percent).toBeLessThan(0);
    }
  });
});

describe("margin vs cost", () => {
  it("uses net sell after line discount and skips lines without cost", () => {
    const margin = lineMarginNet(1000, 10, 600);
    expect(margin.missing).toBe(false);
    if (!margin.missing) {
      expect(margin.amount).toBe(300);
      expect(margin.percent).toBeCloseTo(33.33, 1);
    }
    const lines = [
      { qty: 1, unitPrice: 1000, costPrice: 600, discountPercent: 10 },
      { qty: 1, unitPrice: 5000, costPrice: null },
    ];
    expect(quoteMarginVsCost(lines)).toBe(300);
    expect(quoteMarginVsCost(lines, 0)).toBe(300);
  });

  it("allocates whole-quote header discount to costed lines only", () => {
    const allCosted = [
      { qty: 1, unitPrice: 100, costPrice: 60 },
      { qty: 1, unitPrice: 100, costPrice: 60 },
    ];
    expect(quoteMarginVsCost(allCosted)).toBe(80);
    expect(quoteMarginVsCost(allCosted, 50)).toBe(30);

    const mixed = [
      { qty: 1, unitPrice: 1000, costPrice: 600, discountPercent: 10 },
      { qty: 1, unitPrice: 5000, costPrice: null },
    ];
    // costed net 900, total net 5900, raw margin 300; header ₹590 → 90 on costed share
    expect(quoteMarginVsCost(mixed, 590)).toBe(210);
  });

  it("allows negative margin when header discount exceeds margin", () => {
    const lines = [{ qty: 1, unitPrice: 100, costPrice: 90 }];
    expect(quoteMarginVsCost(lines, 100)).toBe(-90);
  });
});

describe("restoreSellPricesAfterMarkup", () => {
  it("restores pre-markup sell prices after clearing trader markup", () => {
    const before = [
      { key: "a", qty: 1, unitPrice: 150, costPrice: 100 },
      { key: "b", qty: 2, unitPrice: 80, costPrice: 50 },
    ];
    const snap = snapshotPreMarkupSellPrices(before);
    const marked = applyMarkupPercentToLines(before, 10);
    expect(marked[0].unitPrice).toBe(110);
    const cleared = restoreSellPricesAfterMarkup(marked, snap);
    expect(cleared[0].unitPrice).toBe(150);
    expect(cleared[1].unitPrice).toBe(80);
  });

  it("leaves sell prices unchanged when no snapshot exists", () => {
    const lines = [{ key: "a", qty: 1, unitPrice: 150, costPrice: 100 }];
    const marked = applyMarkupPercentToLines(lines, 10);
    const cleared = restoreSellPricesAfterMarkup(marked, null);
    expect(cleared[0].unitPrice).toBe(marked[0].unitPrice);
  });
});

describe("markedUpUnitPrice", () => {
  it("applies percent over the base", () => {
    expect(markedUpUnitPrice(1000, 12.5)).toBe(1125);
  });
});

describe("quoteAppliedMarkupAmount", () => {
  it("on a mixed quote matches dialog preview and ignores uncosted sell", () => {
    const lines = [
      { qty: 1, unitPrice: 100, costPrice: 9900 },
      { qty: 1, unitPrice: 30_000, costPrice: null },
    ];
    const percent = 10;
    const preview = headerMarkupAmount(costSubtotal(lines), percent);
    expect(preview).toBe(990);
    expect(quoteAppliedMarkupAmount(lines, percent)).toBe(990);
    expect(quoteMarginVsCost(lines)).not.toBe(preview);

    const marked = applyMarkupPercentToLines(lines, percent);
    expect(quoteMarkupAmountOnCostedLines(marked)).toBe(990);
    expect(quoteAppliedMarkupAmount(marked, percent)).toBe(990);
  });

  it("on an all-costed quote matches applied markup on prices", () => {
    const lines = [
      { qty: 1, unitPrice: 100, costPrice: 100 },
      { qty: 1, unitPrice: 200, costPrice: 200 },
    ];
    const marked = applyMarkupPercentToLines(lines, 10);
    expect(quoteAppliedMarkupAmount(lines, 10)).toBe(30);
    expect(quoteMarkupAmountOnCostedLines(marked)).toBe(30);
  });
});
