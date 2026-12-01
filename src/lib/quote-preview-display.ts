import { round2 } from "@/lib/accounting/money";
import { effectiveUnitPrice } from "@/lib/quote-discount";
import type { QuoteCalcResult } from "@/lib/tax";

export const QUOTE_FREIGHT_ROW_DESCRIPTION = "Freight / forwarding charges";

export function isQuoteFreightDisplayLine(line: {
  key?: string;
  description?: string;
  unit?: string;
}): boolean {
  if (line.key === "__freight__") return true;
  return (
    (line.description || "").trim().toLowerCase() ===
      QUOTE_FREIGHT_ROW_DESCRIPTION.toLowerCase() &&
    (line.unit || "").trim().toLowerCase() === "lot"
  );
}

/** Sum product quantities for preview/PDF totals (excludes synthetic freight rows). */
export function quotePreviewQtyTotal(
  lines: Array<{ key?: string; description?: string; unit?: string; qty: number }>
): number {
  return lines
    .filter((line) => !isQuoteFreightDisplayLine(line))
    .reduce((sum, line) => sum + line.qty, 0);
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

export function freightTaxRateFromLines(
  lines: Array<{ taxRate: number }>,
  fallback = 18
): number {
  if (lines.length === 0) return fallback;
  return Math.max(...lines.map((line) => Number(line.taxRate) || 0), fallback);
}

export function buildQuotePreviewTableLines(
  lineItems: QuotePreviewDisplayLine[],
  calc: QuoteCalcResult,
  withGst: boolean
): QuotePreviewDisplayLine[] {
  const filled = lineItems.filter(
    (l) =>
      (l.aliasName?.trim() || l.description.trim()) || l.unitPrice > 0 || l.qty > 0
  );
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