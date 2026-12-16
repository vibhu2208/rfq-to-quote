import { MAX_QUOTE_MONEY, MAX_QUOTE_UNIT_PRICE, round2 } from "@/lib/accounting/money";
import { effectiveUnitPrice } from "@/lib/quote-discount";

/** Max quantity per line (editor + API guard). */
export const MAX_QUOTE_LINE_QTY = 1_000_000;

/** Max sell/unit price per line in the quote editor (INR). */
export const MAX_QUOTE_SELL_PRICE = 10_000_000;

/**
 * Display-only ceiling for one quote’s contribution to the /quotes list footer sum.
 * Stored totals above this still show on the row; they are omitted from the aggregate only.
 * (SAVE limits use {@link MAX_QUOTE_MONEY}, which is far higher.)
 */
export const MAX_QUOTE_LIST_FOOTER_GRAND_TOTAL = 10_000_000_000;

/** INR included in the list footer sum; implausible stored totals contribute 0. */
export function quoteGrandTotalForListFooterSum(grandTotal: number): number {
  if (!Number.isFinite(grandTotal) || grandTotal < 0) return 0;
  if (grandTotal > MAX_QUOTE_LIST_FOOTER_GRAND_TOTAL) return 0;
  return round2(grandTotal);
}

export function sumQuoteGrandTotalsForListFooter(totals: readonly number[]): number {
  return round2(
    totals.reduce((acc, total) => acc + quoteGrandTotalForListFooterSum(total), 0)
  );
}

export type AmountLine = {
  name?: string;
  qty: number;
  unitPrice: number;
  discountPercent?: number;
};

function moneyLabel(max: number): string {
  return max.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Explain which amount cannot be saved. Returns null when every amount fits
 * the quote money columns.
 */
export function quoteAmountBlockReason(input: {
  lines: AmountLine[];
  grandTotal: number;
}): string | null {
  const unitMax = moneyLabel(MAX_QUOTE_UNIT_PRICE);
  const totalMax = moneyLabel(MAX_QUOTE_MONEY);

  for (let i = 0; i < input.lines.length; i++) {
    const line = input.lines[i];
    const label = line.name?.trim() || `Line ${i + 1}`;
    const qty = Math.max(0, Number(line.qty) || 0);
    if (qty > MAX_QUOTE_LINE_QTY) {
      return `${label} quantity exceeds the maximum of ${MAX_QUOTE_LINE_QTY.toLocaleString("en-IN")}. Lower the quantity.`;
    }
    if (Number.isFinite(line.unitPrice) && line.unitPrice > MAX_QUOTE_SELL_PRICE) {
      const sellMax = moneyLabel(MAX_QUOTE_SELL_PRICE);
      return `${label} sell price is above the maximum of ₹${sellMax}. Lower the price.`;
    }
    if (Number.isFinite(line.unitPrice) && line.unitPrice > MAX_QUOTE_UNIT_PRICE) {
      return `${label} sell price is above the maximum of ${unitMax}. The previous price was kept.`;
    }
    const net = effectiveUnitPrice(line.unitPrice, line.discountPercent);
    const lineTotal = round2(qty * net);
    if (lineTotal > MAX_QUOTE_MONEY) {
      return `${label} line total ${lineTotal.toLocaleString("en-IN")} exceeds the maximum of ${totalMax}. Lower the quantity or sell price.`;
    }
  }

  if (Number.isFinite(input.grandTotal) && input.grandTotal > MAX_QUOTE_MONEY) {
    return `Grand total exceeds the maximum of ${totalMax}. Lower a line amount before saving.`;
  }
  return null;
}
