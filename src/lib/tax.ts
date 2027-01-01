import {
  calculateDocumentTotals,
  type TaxLineInput,
  type TaxLineResult,
} from "@/lib/accounting/tax-engine";
import {
  getStateCode,
  getStateName,
  normalizeState,
  resolveBuyerStateForGst,
} from "@/lib/accounting/states";
import {
  formatMoney,
  intraStateGstFromTaxable,
  round2,
} from "@/lib/accounting/money";
import { getSellerStateCode } from "@/lib/company";
import { effectiveUnitPrice, preTaxAmount } from "@/lib/quote-discount";
import { freightTaxRateFromLines } from "@/lib/quote-preview-display";

export type ManualOverrides = {
  subtotal?: boolean;
  gstAmount?: boolean;
  otherTaxAmount?: boolean;
  deliveryCharge?: boolean;
  discountAmount?: boolean;
  grandTotal?: boolean;
  /** Last markup % applied in the quote editor. Not a tax override. */
  markupPercent?: number;
};

const MONEY_OVERRIDE_KEYS = [
  "subtotal",
  "gstAmount",
  "otherTaxAmount",
  "deliveryCharge",
  "discountAmount",
  "grandTotal",
] as const;

export function hasManualMoneyOverride(overrides: ManualOverrides | null | undefined): boolean {
  if (!overrides) return false;
  return MONEY_OVERRIDE_KEYS.some((key) => Boolean(overrides[key]));
}

/** Quote adjustments bar amounts are always derived — ignore client manual overrides. */
const ADJUSTMENT_DERIVED_OVERRIDE_KEYS = [
  "otherTaxAmount",
  "deliveryCharge",
  "discountAmount",
  "grandTotal",
] as const;

export function stripAdjustmentAmountOverrides(
  overrides: ManualOverrides | null | undefined
): ManualOverrides {
  if (!overrides) return {};
  const next = { ...overrides };
  for (const key of ADJUSTMENT_DERIVED_OVERRIDE_KEYS) {
    delete next[key];
  }
  return next;
}

export type LineInput = {
  qty: number;
  unitPrice: number;
  taxRate: number;
  discountPercent?: number;
  /** unitPrice already includes GST. */
  taxInclusive?: boolean;
};

export type QuoteCalcInput = {
  lines: LineInput[];
  withGst: boolean;
  buyerState: string;
  buyerGstin?: string | null;
  sellerState: string;
  gstMode?: "AUTO" | "CGST_SGST" | "IGST";
  deliveryCharge?: number;
  discountPercent?: number;
  discountAmount?: number;
  otherTaxAmount?: number;
  overrides?: ManualOverrides;
  previous?: Partial<{
    subtotal: number;
    gstAmount: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    otherTaxAmount: number;
    deliveryCharge: number;
    discountAmount: number;
    grandTotal: number;
  }>;
};

export type QuoteCalcResult = {
  lineTotals: number[];
  subtotal: number;
  discountAmount: number;
  taxable: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  gstSplit: "CGST_SGST" | "IGST" | "NONE";
  /** Total GST per rate bucket — same basis as header CGST/SGST/IGST. */
  gstByRate: Array<[number, number]>;
  otherTaxAmount: number;
  deliveryCharge: number;
  grandTotal: number;
};

export function resolveGstSplit(
  withGst: boolean,
  buyerState: string,
  sellerState: string,
  gstMode: "AUTO" | "CGST_SGST" | "IGST" = "AUTO",
  buyerGstin?: string | null
): "CGST_SGST" | "IGST" | "NONE" {
  if (!withGst) return "NONE";
  if (gstMode === "CGST_SGST") return "CGST_SGST";
  if (gstMode === "IGST") return "IGST";
  const buyerForGst = resolveBuyerStateForGst(buyerState, buyerGstin);
  const buyerCode = getStateCode(buyerForGst);
  // Fall back to GSTIN-derived seller code so Auto never treats a UP seller as MH.
  const sellerCode = getStateCode(sellerState) || getSellerStateCode();
  if (buyerCode) {
    return buyerCode === sellerCode ? "CGST_SGST" : "IGST";
  }
  const buyer = normalizeState(buyerForGst);
  const seller =
    normalizeState(sellerState) ||
    normalizeState(getStateName(sellerCode) || "");
  if (!buyer || !seller) return "CGST_SGST";
  return buyer === seller ? "CGST_SGST" : "IGST";
}

/** Short explanation for the GST auto option, including the no-buyer fallback. */
export function describeGstAuto(
  buyerState: string,
  sellerState: string,
  buyerGstin?: string | null
): string {
  const effectiveBuyer = resolveBuyerStateForGst(buyerState, buyerGstin);
  const split = resolveGstSplit(
    true,
    buyerState,
    sellerState,
    "AUTO",
    buyerGstin
  );
  const fromGstin = !buyerState.trim() && Boolean(effectiveBuyer.trim());
  if (!buyerState.trim() && !effectiveBuyer.trim()) {
    return "Auto: intra-state (CGST + SGST) — no buyer state set";
  }
  const kind =
    split === "IGST" ? "inter-state (IGST)" : "intra-state (CGST + SGST)";
  if (fromGstin) {
    return `Auto: ${kind} — ${effectiveBuyer} (from GSTIN)`;
  }
  return split === "IGST"
    ? "Auto: inter-state (IGST)"
    : "Auto: intra-state (CGST + SGST)";
}

function quotePricedTaxLineInputs(input: QuoteCalcInput): TaxLineInput[] {
  return input.lines.map((line) => {
    const unitPrice = effectiveUnitPrice(line.unitPrice, line.discountPercent);
    return {
      qty: line.qty,
      unitPrice,
      taxRate: line.taxRate,
      ...(input.withGst && line.taxInclusive
        ? { inclusiveAmount: round2(Number(line.qty) * unitPrice) }
        : {}),
    };
  });
}

function quoteHeaderDiscountForDocument(
  input: QuoteCalcInput,
  pricedLines: TaxLineInput[]
): number {
  const overrides = input.overrides ?? {};
  const prev = input.previous ?? {};
  const lineTotals = pricedLines.map((line) => {
    const gross = round2(Number(line.qty) * Number(line.unitPrice));
    return line.inclusiveAmount != null
      ? preTaxAmount(gross, line.taxRate)
      : gross;
  });
  const subtotal = round2(lineTotals.reduce((a, b) => a + b, 0));

  if (overrides.discountAmount && prev.discountAmount != null) {
    return prev.discountAmount;
  }
  if (
    input.discountAmount != null &&
    input.discountAmount > 0 &&
    !(input.discountPercent && input.discountPercent > 0)
  ) {
    return round2(input.discountAmount);
  }
  if (input.discountPercent && input.discountPercent > 0) {
    return round2((subtotal * Number(input.discountPercent)) / 100);
  }
  return round2(input.discountAmount ?? 0);
}

/** Per-line tax/amount after header discount allocation — matches summary totals. */
export function quoteDocumentLineResults(input: QuoteCalcInput): TaxLineResult[] {
  const pricedLines = quotePricedTaxLineInputs(input);
  const discountAmount = quoteHeaderDiscountForDocument(input, pricedLines);
  const sellerCode = getStateCode(input.sellerState) || getSellerStateCode();
  const effectiveBuyerState = resolveBuyerStateForGst(
    input.buyerState,
    input.buyerGstin
  );
  const buyerCode = getStateCode(effectiveBuyerState) || sellerCode;
  const deliveryCharge = round2(input.deliveryCharge ?? 0);
  const freightTaxRate = freightTaxRateFromLines(pricedLines);

  return calculateDocumentTotals({
    lines: pricedLines,
    sellerStateCode: sellerCode,
    placeOfSupplyCode: buyerCode,
    withGst: input.withGst,
    headerDiscountAmount: discountAmount,
    freightAmount: deliveryCharge,
    freightTaxable: deliveryCharge > 0,
    freightTaxRate,
    gstMode: input.gstMode ?? "AUTO",
  }).lines;
}

/**
 * Quote preview calculator. Prefer calculateDocumentTotals for statutory invoices.
 * Manual override fields keep previous values for backwards-compatible quote editing.
 */
export function calculateQuoteTotals(input: QuoteCalcInput): QuoteCalcResult {
  const overrides = input.overrides ?? {};
  const prev = input.previous ?? {};

  const pricedLines = input.lines.map((line) => {
    const unitPrice = effectiveUnitPrice(line.unitPrice, line.discountPercent);
    return {
      qty: line.qty,
      unitPrice,
      taxRate: line.taxRate,
      ...(input.withGst && line.taxInclusive
        ? { inclusiveAmount: round2(Number(line.qty) * unitPrice) }
        : {}),
    };
  });

  const lineTotals = pricedLines.map((line) => {
    const gross = round2(Number(line.qty) * Number(line.unitPrice));
    return line.inclusiveAmount != null ? preTaxAmount(gross, line.taxRate) : gross;
  });

  const subtotal =
    overrides.subtotal && prev.subtotal != null
      ? prev.subtotal
      : round2(lineTotals.reduce((a, b) => a + b, 0));

  let discountAmount: number;
  if (overrides.discountAmount && prev.discountAmount != null) {
    discountAmount = prev.discountAmount;
  } else if (
    input.discountAmount != null &&
    input.discountAmount > 0 &&
    !(input.discountPercent && input.discountPercent > 0)
  ) {
    discountAmount = round2(input.discountAmount);
  } else if (input.discountPercent && input.discountPercent > 0) {
    discountAmount = round2((subtotal * Number(input.discountPercent)) / 100);
  } else {
    discountAmount = round2(input.discountAmount ?? 0);
  }

  const deliveryCharge =
    overrides.deliveryCharge && prev.deliveryCharge != null
      ? prev.deliveryCharge
      : round2(input.deliveryCharge ?? 0);

  const otherTaxAmount =
    overrides.otherTaxAmount && prev.otherTaxAmount != null
      ? prev.otherTaxAmount
      : round2(input.otherTaxAmount ?? 0);

  const sellerCode = getStateCode(input.sellerState) || getSellerStateCode();
  const effectiveBuyerState = resolveBuyerStateForGst(
    input.buyerState,
    input.buyerGstin
  );
  const buyerCode = getStateCode(effectiveBuyerState) || sellerCode;
  let gstSplit = resolveGstSplit(
    input.withGst,
    input.buyerState,
    input.sellerState,
    input.gstMode ?? "AUTO",
    input.buyerGstin
  );

  let taxable = round2(Math.max(0, subtotal - discountAmount));
  let gstAmount = 0;
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;
  let gstByRate: Array<[number, number]> = [];
  let grandTotalFromCalc: number | null = null;

  if (overrides.gstAmount && prev.gstAmount != null) {
    gstAmount = prev.gstAmount;
    if (prev.cgstAmount != null && prev.sgstAmount != null) {
      cgstAmount = prev.cgstAmount;
      sgstAmount = prev.sgstAmount;
    } else if (gstSplit === "CGST_SGST" && taxable > 0) {
      const rate = freightTaxRateFromLines(pricedLines);
      const half = intraStateGstFromTaxable(taxable, rate);
      cgstAmount = half.cgstAmount;
      sgstAmount = half.sgstAmount;
    } else {
      cgstAmount = prev.cgstAmount ?? round2(gstAmount / 2);
      sgstAmount = prev.sgstAmount ?? round2(gstAmount / 2);
    }
    igstAmount = prev.igstAmount ?? (gstSplit === "IGST" ? gstAmount : 0);
  } else if (input.withGst) {
    const freightTaxRate = freightTaxRateFromLines(pricedLines);
    const calc = calculateDocumentTotals({
      lines: pricedLines,
      sellerStateCode: sellerCode,
      placeOfSupplyCode: buyerCode,
      withGst: true,
      headerDiscountAmount: discountAmount,
      freightAmount: deliveryCharge,
      freightTaxable: deliveryCharge > 0,
      freightTaxRate,
      gstMode: input.gstMode ?? "AUTO",
    });

    taxable = calc.taxable;
    gstAmount = calc.gstAmount;
    cgstAmount = calc.cgstAmount;
    sgstAmount = calc.sgstAmount;
    igstAmount = calc.igstAmount;
    gstByRate = calc.gstByRate;
    // Keep label + amounts on the same determination.
    gstSplit = calc.gstSplit;
    grandTotalFromCalc = round2(calc.grandTotal + otherTaxAmount);
  }

  let grandTotal: number;
  if (overrides.grandTotal && prev.grandTotal != null) {
    grandTotal = prev.grandTotal;
  } else if (grandTotalFromCalc != null) {
    grandTotal = grandTotalFromCalc;
  } else {
    grandTotal = round2(taxable + gstAmount + otherTaxAmount + deliveryCharge);
  }

  return {
    lineTotals,
    subtotal,
    discountAmount,
    taxable,
    gstAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    gstSplit,
    gstByRate,
    otherTaxAmount,
    deliveryCharge,
    grandTotal,
  };
}

export { formatMoney, calculateDocumentTotals };
