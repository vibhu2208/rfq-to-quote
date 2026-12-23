import {
  aggregateGstFromTaxableByRate,
  igstFromTaxable,
  intraStateGstFromTaxable,
  round2,
  sumTaxableByRate,
} from "@/lib/accounting/money";
import { preTaxAmount } from "@/lib/quote-discount";
import { getStateCode } from "@/lib/accounting/states";

export const TAX_RULE_VERSION = "gst-domestic-goods-v1";

export type TaxLineInput = {
  qty: number;
  unitPrice: number;
  taxRate: number;
  discountAmount?: number;
  /**
   * Set when the price already includes GST: the line's payable amount.
   * Taxable value is derived from it and qty/unitPrice are ignored.
   */
  inclusiveAmount?: number;
};

export type DocumentTaxInput = {
  lines: TaxLineInput[];
  sellerStateCode: string;
  placeOfSupplyCode: string;
  withGst?: boolean;
  headerDiscountAmount?: number;
  discountAmount?: number;
  discountPercent?: number;
  freightAmount?: number;
  freightTaxable?: boolean;
  freightTaxRate?: number;
  gstMode?: "AUTO" | "CGST_SGST" | "IGST";
  ruleVersion?: string;
};

export type TaxLineResult = {
  lineGross: number;
  lineDiscount: number;
  taxableValue: number;
  taxRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  taxAmount: number;
  lineTotal: number;
};

export type DocumentTaxResult = {
  lines: TaxLineResult[];
  subtotal: number;
  discountAmount: number;
  taxable: number;
  freightAmount: number;
  freightTaxAmount: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  /** Total GST amount per statutory rate bucket `[rate%, tax]`. */
  gstByRate: Array<[number, number]>;
  gstSplit: "CGST_SGST" | "IGST" | "NONE";
  grandTotal: number;
  ruleVersion: string;
  sellerStateCode: string;
  placeOfSupplyCode: string;
};

export function resolveGstSplitByCodes(
  withGst: boolean,
  sellerStateCode: string,
  placeOfSupplyCode: string,
  gstMode: "AUTO" | "CGST_SGST" | "IGST" = "AUTO"
): "CGST_SGST" | "IGST" | "NONE" {
  if (!withGst) return "NONE";
  if (gstMode === "CGST_SGST") return "CGST_SGST";
  if (gstMode === "IGST") return "IGST";
  const seller = getStateCode(sellerStateCode);
  const pos = getStateCode(placeOfSupplyCode);
  if (!seller || !pos) {
    throw new Error("sellerStateCode and placeOfSupplyCode are required for GST determination");
  }
  return seller === pos ? "CGST_SGST" : "IGST";
}

/** Alias for callers expecting state-code naming. */
export const resolveGstSplitByStateCode = resolveGstSplitByCodes;

/**
 * Deterministic GST engine for MVP domestic goods.
 * Header discount is allocated proportionally to line gross after line discounts.
 */
export function calculateDocumentTotals(input: DocumentTaxInput): DocumentTaxResult {
  const withGst = input.withGst !== false;
  const ruleVersion = input.ruleVersion ?? TAX_RULE_VERSION;
  const sellerStateCode = getStateCode(input.sellerStateCode) ?? input.sellerStateCode;
  const placeOfSupplyCode = getStateCode(input.placeOfSupplyCode) ?? input.placeOfSupplyCode;

  const split = resolveGstSplitByCodes(
    withGst,
    sellerStateCode,
    placeOfSupplyCode,
    input.gstMode ?? "AUTO"
  );

  const baseLines = input.lines.map((l) => {
    const inclusiveAmount =
      l.inclusiveAmount != null && split !== "NONE" ? round2(l.inclusiveAmount) : null;
    const lineGross =
      inclusiveAmount != null
        ? preTaxAmount(inclusiveAmount, Number(l.taxRate))
        : round2(Number(l.qty) * Number(l.unitPrice));
    const lineDiscount = round2(Math.min(lineGross, Number(l.discountAmount ?? 0)));
    return { lineGross, lineDiscount, taxRate: Number(l.taxRate), inclusiveAmount };
  });

  const grossAfterLineDisc = round2(
    baseLines.reduce((s, l) => s + Math.max(0, l.lineGross - l.lineDiscount), 0)
  );
  let headerDiscount = round2(
    Math.max(0, Number(input.headerDiscountAmount ?? input.discountAmount ?? 0))
  );
  if (headerDiscount <= 0 && input.discountPercent && input.discountPercent > 0) {
    headerDiscount = round2((grossAfterLineDisc * Number(input.discountPercent)) / 100);
  }
  headerDiscount = round2(Math.min(grossAfterLineDisc, headerDiscount));

  const lines: TaxLineResult[] = baseLines.map((l) => {
    const afterLine = Math.max(0, l.lineGross - l.lineDiscount);
    const share = grossAfterLineDisc > 0 ? afterLine / grossAfterLineDisc : 0;
    const allocatedHeader = round2(headerDiscount * share);
    const taxableValue = round2(Math.max(0, afterLine - allocatedHeader));
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    let taxAmount = 0;
    if (split !== "NONE") {
      if (split === "CGST_SGST") {
        const half = intraStateGstFromTaxable(taxableValue, l.taxRate);
        cgst = half.cgstAmount;
        sgst = half.sgstAmount;
        taxAmount = half.taxAmount;
      } else {
        taxAmount = igstFromTaxable(taxableValue, l.taxRate);
        igst = taxAmount;
      }
    }
    return {
      lineGross: l.lineGross,
      lineDiscount: round2(l.lineDiscount + allocatedHeader),
      taxableValue,
      taxRate: l.taxRate,
      cgstAmount: cgst,
      sgstAmount: sgst,
      igstAmount: igst,
      taxAmount,
      lineTotal: round2(taxableValue + taxAmount),
    };
  });

  // Fix leftover header discount paise on last line if needed
  const allocated = round2(lines.reduce((s, l) => s + l.lineDiscount, 0) - baseLines.reduce((s, l) => s + l.lineDiscount, 0));
  const headerDiff = round2(headerDiscount - allocated);
  if (headerDiff !== 0 && lines.length > 0) {
    const last = lines[lines.length - 1];
    last.lineDiscount = round2(last.lineDiscount + headerDiff);
    last.taxableValue = round2(Math.max(0, last.taxableValue - headerDiff));
    if (split !== "NONE") {
      if (split === "CGST_SGST") {
        const half = intraStateGstFromTaxable(last.taxableValue, last.taxRate);
        last.cgstAmount = half.cgstAmount;
        last.sgstAmount = half.sgstAmount;
        last.taxAmount = half.taxAmount;
        last.igstAmount = 0;
      } else {
        last.taxAmount = igstFromTaxable(last.taxableValue, last.taxRate);
        last.igstAmount = last.taxAmount;
        last.cgstAmount = 0;
        last.sgstAmount = 0;
      }
      last.lineTotal = round2(last.taxableValue + last.taxAmount);
    } else {
      last.lineTotal = last.taxableValue;
    }
  }

  // Undiscounted tax-inclusive lines must add back to exactly the quoted price,
  // so their GST is the remainder rather than a fresh rounding of rate x taxable.
  const exact = new Set<TaxLineResult>();
  lines.forEach((line, i) => {
    const amount = baseLines[i].inclusiveAmount;
    if (amount == null || line.lineDiscount !== 0) return;
    line.taxAmount = round2(amount - line.taxableValue);
    if (split === "CGST_SGST") {
      line.cgstAmount = round2(line.taxAmount / 2);
      line.sgstAmount = round2(line.taxAmount - line.cgstAmount);
    } else {
      line.igstAmount = line.taxAmount;
    }
    line.lineTotal = amount;
    exact.add(line);
  });

  const freightAmount = round2(Math.max(0, Number(input.freightAmount ?? 0)));
  const freightTaxable = input.freightTaxable !== false;
  const freightTaxRate = Number(input.freightTaxRate ?? 18);
  let freightTaxAmount = 0;
  if (freightAmount > 0 && freightTaxable && split !== "NONE") {
    if (split === "CGST_SGST") {
      freightTaxAmount = intraStateGstFromTaxable(freightAmount, freightTaxRate).taxAmount;
    } else {
      freightTaxAmount = igstFromTaxable(freightAmount, freightTaxRate);
    }
  }

  const subtotal = round2(baseLines.reduce((s, l) => s + l.lineGross, 0));
  const discountAmount = round2(
    baseLines.reduce((s, l) => s + l.lineDiscount, 0) + headerDiscount
  );
  const taxable = round2(lines.reduce((s, l) => s + l.taxableValue, 0) + (freightTaxable ? freightAmount : 0));
  const taxableBuckets = sumTaxableByRate([
    ...lines
      .filter((l) => !exact.has(l))
      .map((l) => ({ taxRate: l.taxRate, taxable: l.taxableValue })),
    ...(freightTaxable && freightAmount > 0
      ? [{ taxRate: freightTaxRate, taxable: freightAmount }]
      : []),
  ]);
  const aggregated = aggregateGstFromTaxableByRate(taxableBuckets, split);
  let { cgstAmount, sgstAmount, igstAmount, gstAmount } = aggregated;
  const gstByRate = new Map(aggregated.gstByRate);
  for (const line of exact) {
    if (line.taxAmount <= 0) continue;
    cgstAmount = round2(cgstAmount + line.cgstAmount);
    sgstAmount = round2(sgstAmount + line.sgstAmount);
    igstAmount = round2(igstAmount + line.igstAmount);
    gstAmount = round2(gstAmount + line.taxAmount);
    gstByRate.set(line.taxRate, round2((gstByRate.get(line.taxRate) || 0) + line.taxAmount));
  }
  const grandTotal = round2(
    lines.reduce((s, l) => s + l.taxableValue, 0) + freightAmount + gstAmount
  );

  return {
    lines,
    subtotal,
    discountAmount,
    taxable,
    freightAmount,
    freightTaxAmount,
    gstAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    gstByRate: [...gstByRate].sort((a, b) => a[0] - b[0]),
    gstSplit: split,
    grandTotal,
    ruleVersion,
    sellerStateCode,
    placeOfSupplyCode,
  };
}
