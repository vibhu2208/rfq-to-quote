import { round2 } from "@/lib/accounting/money";
import { effectiveUnitPrice } from "@/lib/quote-discount";
import { filterPlaceholderQuoteLines } from "@/lib/quote-line-content";
import {
  formatQuoteUnit,
  normalizeQuoteUnit,
  quoteShowUnit,
} from "@/lib/quote-format";
import type { QuoteCalcResult } from "@/lib/tax";

export const QUOTE_FREIGHT_ROW_DESCRIPTION = "Freight / forwarding charges";

export function isQuoteFreightDisplayLine(line: {
  key?: string;
  description?: string;
  unit?: string | null;
}): boolean {
  if (line.key === "__freight__") return true;
  return (
    (line.description || "").trim().toLowerCase() ===
      QUOTE_FREIGHT_ROW_DESCRIPTION.toLowerCase() &&
    (line.unit || "").trim().toLowerCase() === "lot"
  );
}

/** Lines fed to quote total calculators — excludes synthetic freight rows already in deliveryCharge. */
export function quoteProductLinesForTotals<T extends {
  key?: string;
  description?: string;
  unit?: string;
}>(lines: T[]): T[] {
  return lines.filter((line) => !isQuoteFreightDisplayLine(line));
}

/** Sum product quantities for preview/PDF totals (excludes synthetic freight rows). */
export function quotePreviewQtyTotal(
  lines: Array<{
    key?: string;
    description?: string;
    unit?: string | null;
    qty: number;
  }>
): number {
  return lines
    .filter((line) => !isQuoteFreightDisplayLine(line))
    .reduce((sum, line) => {
      const q = Number(line.qty);
      return Number.isFinite(q) ? sum + q : sum;
    }, 0);
}

/** Total-row qty cell — never a placeholder; blank when there is no valid sum. */
export function formatQuotePreviewTotalQty(total: number): string {
  if (!Number.isFinite(total) || total <= 0) return "";
  return Number.isInteger(total) ? String(total) : String(round2(total));
}

type QuoteTotalsQtyLine = {
  key?: string;
  description?: string;
  unit?: string | null;
  qty: number;
};

function quoteProductQtyLines<T extends QuoteTotalsQtyLine>(lines: T[]): T[] {
  return lines.filter((line) => {
    if (!Number.isFinite(Number(line.qty))) return false;
    return !isQuoteFreightDisplayLine({
      key: line.key,
      description: line.description,
      unit: line.unit ?? undefined,
    });
  });
}

/** Canonical unit key for totals — case-insensitive; pc/pcs collapse to pcs. */
export function quoteTotalsUnitKey(unit?: string | null): string {
  const normalized = normalizeQuoteUnit(unit);
  if (/^(pc|pcs|piece|pieces)$/i.test((unit || "").trim())) return "pcs";
  return normalized.toLowerCase();
}

/**
 * Preview/PDF totals-row quantity: sum with optional unit when every counted line
 * shares the same unit; plain number when units differ.
 */
export function formatTotalsQuantity(
  items: QuoteTotalsQtyLine[],
  showUnit?: boolean | null
): string {
  const totalLabel = formatQuotePreviewTotalQty(quotePreviewQtyTotal(items));
  if (!totalLabel || !quoteShowUnit(showUnit)) return totalLabel;

  const counted = quoteProductQtyLines(items).filter((line) => Number(line.qty) > 0);
  if (counted.length === 0) return totalLabel;

  const unitKeys = new Set(counted.map((line) => quoteTotalsUnitKey(line.unit)));
  if (unitKeys.size !== 1) return totalLabel;

  const displayUnit = formatQuoteUnit(counted[0]?.unit);
  return `${totalLabel} ${displayUnit}`;
}

export function quotePreviewQtyByUnit(
  lines: Array<{ key?: string; description?: string; unit?: string; qty: number }>
): Map<string, number> {
  const qtyByUnit = new Map<string, number>();
  for (const line of lines.filter((row) => !isQuoteFreightDisplayLine(row))) {
    const unit = (line.unit || "pcs").trim().toLowerCase() || "pcs";
    const q = Number(line.qty);
    if (!Number.isFinite(q)) continue;
    qtyByUnit.set(unit, (qtyByUnit.get(unit) || 0) + q);
  }
  return qtyByUnit;
}

export type QuotePreviewDisplayLine = {
  key: string;
  description: string;
  aliasName?: string;
  qty: number;
  unit: string;
  unitPrice: number;
  discountPercent?: number;
  warrantyQty?: number;
  warrantyUnit?: string;
  warrantyService?: string;
  hsnCode?: string | null;
  taxRate: number;
};

export function quoteLineTaxAmount(
  line: Pick<QuotePreviewDisplayLine, "qty" | "unitPrice" | "discountPercent" | "taxRate">,
  withGst: boolean
): number {
  if (!withGst || line.taxRate <= 0) return 0;
  const net = effectiveUnitPrice(line.unitPrice, line.discountPercent);
  const taxable = round2(line.qty * net);
  return round2((taxable * line.taxRate) / 100);
}

/** Table "Total" tax cell — matches editor `calc.gstAmount` (includes freight GST). */
export function quotePreviewTableTotalTax(calc: QuoteCalcResult, withGst: boolean): number {
  if (!withGst) return 0;
  return round2(calc.gstAmount);
}

/** GST rate applied to freight — max product-line rate, or fallback when there are no lines. */
export function freightTaxRateFromLines(
  lines: Array<{ taxRate: number }>,
  fallback = 18
): number {
  if (lines.length === 0) return fallback;
  return Math.max(...lines.map((line) => Number(line.taxRate) || 0));
}

export function buildQuotePreviewTableLines(
  lineItems: QuotePreviewDisplayLine[],
  calc: QuoteCalcResult,
  withGst: boolean
): QuotePreviewDisplayLine[] {
  const filled = filterPlaceholderQuoteLines(lineItems);
  const base = filled.length > 0 ? filled : lineItems.slice(0, 1);
  if (!withGst || calc.deliveryCharge <= 0) return base;

  const freightRate = freightTaxRateFromLines(base);
  return [
    ...base,
    {
      key: "__freight__",
      description: QUOTE_FREIGHT_ROW_DESCRIPTION,
      qty: 1,
      unit: "lot",
      unitPrice: calc.deliveryCharge,
      discountPercent: 0,
      taxRate: freightRate,
    },
  ];
}