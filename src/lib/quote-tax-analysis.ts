import { round2 } from "@/lib/accounting/money";
import { effectiveUnitPrice } from "@/lib/quote-discount";
import {
  formatTaxAnalysis,
  type QuoteGstSplitLabel,
} from "@/lib/quote-format";
import {
  freightTaxRateFromLines,
  isQuoteFreightDisplayLine,
} from "@/lib/quote-preview-display";
import type { QuoteCalcResult } from "@/lib/tax";

export type QuoteTaxAnalysisLine = {
  qty: number;
  unitPrice: number;
  taxRate: number;
  discountPercent?: number;
  description?: string;
  unit?: string;
  key?: string;
};

function lineTaxAmount(line: QuoteTaxAnalysisLine, withGst: boolean): number {
  if (!withGst || line.taxRate <= 0) return 0;
  const net = effectiveUnitPrice(line.unitPrice, line.discountPercent);
  const taxable = round2(line.qty * net);
  return round2((taxable * line.taxRate) / 100);
}

function productLinesForTax(
  lines: QuoteTaxAnalysisLine[]
): QuoteTaxAnalysisLine[] {
  return lines.filter((line) => !isQuoteFreightDisplayLine(line));
}

function freightAlreadyInLines(
  lines: QuoteTaxAnalysisLine[],
  deliveryCharge: number
): boolean {
  if (deliveryCharge <= 0) return false;
  return lines.some(
    (line) =>
      isQuoteFreightDisplayLine(line) &&
      round2(line.qty * effectiveUnitPrice(line.unitPrice, line.discountPercent)) ===
        round2(deliveryCharge)
  );
}

/** Preview/PDF tax analysis — uses calculator totals when freight is taxed. */
export function buildQuoteTaxAnalysisInput(input: {
  calc: QuoteCalcResult;
  withGst: boolean;
  lines: QuoteTaxAnalysisLine[];
  discountPercent?: number;
  otherTaxAmount?: number;
  otherTaxLabel?: string;
}) {
  const gstBuckets = new Map<number, number>();
  const productLines = productLinesForTax(input.lines);

  if (input.withGst && input.calc.gstByRate.length > 0) {
    for (const [rate, tax] of input.calc.gstByRate) {
      if (rate <= 0 || tax <= 0) continue;
      gstBuckets.set(rate, round2(tax));
    }
  } else if (input.withGst) {
    for (const line of input.lines) {
      const tax = lineTaxAmount(line, true);
      if (line.taxRate <= 0 || tax <= 0) continue;
      gstBuckets.set(
        line.taxRate,
        round2((gstBuckets.get(line.taxRate) || 0) + tax)
      );
    }

    const freightTaxed = input.calc.deliveryCharge > 0;
    if (
      freightTaxed &&
      !freightAlreadyInLines(input.lines, input.calc.deliveryCharge)
    ) {
      const freightRate = freightTaxRateFromLines(productLines);
      const freightTax = round2(
        (input.calc.deliveryCharge * freightRate) / 100
      );
      if (freightTax > 0) {
        gstBuckets.set(
          freightRate,
          round2((gstBuckets.get(freightRate) || 0) + freightTax)
        );
      }
    }
  }

  return {
    taxable: input.calc.taxable,
    withGst: input.withGst,
    gstBuckets: Array.from(gstBuckets.entries()).sort((a, b) => a[0] - b[0]),
    gstAmount: input.calc.gstAmount,
    discountAmount: input.calc.discountAmount,
    discountPercent: input.discountPercent,
    deliveryCharge: input.calc.deliveryCharge,
    otherTaxAmount: input.calc.otherTaxAmount,
    otherTaxLabel: input.otherTaxLabel,
    gstSplit: input.calc.gstSplit as QuoteGstSplitLabel,
  };
}

export function formatQuoteTaxAnalysis(
  input: Parameters<typeof buildQuoteTaxAnalysisInput>[0]
): string {
  return formatTaxAnalysis(buildQuoteTaxAnalysisInput(input));
}