import {
  clampQuoteUnitPrice,
  MAX_QUOTE_MONEY,
  MAX_QUOTE_UNIT_PRICE,
  round2,
} from "@/lib/accounting/money";
import {
  MAX_QUOTE_LINE_QTY,
  MAX_QUOTE_SELL_PRICE,
  quoteAmountBlockReason,
} from "@/lib/quote-amount-limits";
import { effectiveUnitPrice, preTaxAmount } from "@/lib/quote-discount";

export class QuoteLineValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuoteLineValidationError";
  }
}

export type QuoteLineSanitizeInput = {
  productId: string | null;
  description: string;
  aliasName: string;
  qty: number;
  unit: string;
  unitPrice: number;
  costPrice?: number | null;
  costVendorName?: string;
  taxRate: number;
  lineTotal: number;
  sortOrder: number;
  discountPercent?: number;
  taxInclusive?: boolean;
};

function assertQty(qty: number, label: string): number {
  const n = Number(qty);
  if (!Number.isFinite(n) || n < 1) {
    throw new QuoteLineValidationError(
      `${label}: quantity must be greater than 0.`
    );
  }
  if (n > MAX_QUOTE_LINE_QTY) {
    throw new QuoteLineValidationError(
      `${label}: quantity exceeds the maximum of ${MAX_QUOTE_LINE_QTY.toLocaleString("en-IN")}.`
    );
  }
  return n;
}

function clampTaxRate(rate: number): number {
  const n = Number(rate);
  if (!Number.isFinite(n) || n < 0) return 18;
  return Math.min(100, n);
}

/**
 * Clamp money fields and recompute line total before QuoteLineItem.createMany.
 * Throws QuoteLineValidationError when amounts cannot fit DB columns.
 */
export function sanitizeQuoteLinesForCreate(
  lines: QuoteLineSanitizeInput[]
): QuoteLineSanitizeInput[] {
  const sanitized = lines.map((line, index) => {
    const label = line.aliasName?.trim() || line.description?.trim() || `Line ${index + 1}`;
    const qty = assertQty(line.qty, label);
    const rawUnit = Number(line.unitPrice);
    if (!Number.isFinite(rawUnit) || rawUnit < 0) {
      throw new QuoteLineValidationError(`${label}: sell price cannot be negative.`);
    }
    if (rawUnit > MAX_QUOTE_SELL_PRICE) {
      throw new QuoteLineValidationError(
        `${label}: sell price exceeds the maximum of ₹${MAX_QUOTE_SELL_PRICE.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`
      );
    }
    if (rawUnit > MAX_QUOTE_UNIT_PRICE) {
      throw new QuoteLineValidationError(
        `Sell price is above the maximum allowed. Lower the price before saving.`
      );
    }
    const unitPrice = clampQuoteUnitPrice(rawUnit);
    const discountPercent = line.discountPercent ?? 0;
    const net = effectiveUnitPrice(unitPrice, discountPercent);
    const lineTotal = round2(qty * net);
    const costPrice =
      line.costPrice != null && line.costPrice > 0
        ? clampQuoteUnitPrice(line.costPrice)
        : null;
  return {
      ...line,
      qty,
      unitPrice,
      costPrice,
      taxRate: clampTaxRate(line.taxRate),
      lineTotal: line.taxInclusive ? preTaxAmount(lineTotal, clampTaxRate(line.taxRate)) : lineTotal,
      sortOrder: line.sortOrder ?? index,
    };
  });

  const block = quoteAmountBlockReason({
    lines: sanitized.map((l) => ({
      name: l.aliasName || l.description || `Line ${l.sortOrder + 1}`,
      qty: l.qty,
      unitPrice: l.unitPrice,
      discountPercent: l.discountPercent,
    })),
    grandTotal: sanitized.reduce((s, l) => s + l.lineTotal, 0),
  });
  if (block) throw new QuoteLineValidationError(block);

  for (const line of sanitized) {
    if (line.lineTotal > MAX_QUOTE_MONEY) {
      throw new QuoteLineValidationError(
        `Line total exceeds the maximum allowed (${MAX_QUOTE_MONEY}). Lower quantity or sell price.`
      );
    }
  }

  return sanitized;
}