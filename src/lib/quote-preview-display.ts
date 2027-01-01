import { igstFromTaxable, intraStateGstFromTaxable, round2 } from "@/lib/accounting/money";
import { quoteLineAmounts } from "@/lib/quote-discount";
import { filterPlaceholderQuoteLines } from "@/lib/quote-line-content";
import { QUOTE_CLOSING } from "@/lib/quote-format";
import {
  formatQuoteUnit,
  normalizeQuoteUnit,
  quoteShowUnit,
} from "@/lib/quote-format";
import {
  quoteDocumentLineResults,
  type QuoteCalcInput,
  type QuoteCalcResult,
} from "@/lib/tax";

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
  taxInclusive?: boolean;
  warrantyQty?: number;
  warrantyUnit?: string;
  warrantyService?: string;
  hsnCode?: string | null;
  taxRate: number;
};

export function quoteLineTaxAmount(
  line: Pick<
    QuotePreviewDisplayLine,
    "qty" | "unitPrice" | "discountPercent" | "taxRate" | "taxInclusive"
  >,
  withGst: boolean
): number {
  if (!withGst || line.taxRate <= 0) return 0;
  return quoteLineAmounts(line, withGst).tax;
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

export type QuoteLineTaxAmountInput = Pick<
  QuoteCalcInput,
  | "lines"
  | "withGst"
  | "buyerState"
  | "buyerGstin"
  | "sellerState"
  | "gstMode"
  | "deliveryCharge"
  | "discountPercent"
  | "discountAmount"
  | "overrides"
  | "previous"
>;

/** Line tax + payable amount aligned with quote summary when header discount applies. */
export function quotePreviewLineTaxAndAmount(
  line: QuotePreviewDisplayLine,
  lineIndex: number,
  calcInput: QuoteLineTaxAmountInput,
  documentLines?: ReturnType<typeof quoteDocumentLineResults>,
  gstSplit: "CGST_SGST" | "IGST" | "NONE" = "CGST_SGST"
): { tax: number; amount: number } {
  if (isQuoteFreightDisplayLine(line)) {
    if (!calcInput.withGst || (calcInput.deliveryCharge ?? 0) <= 0) {
      return { tax: 0, amount: round2(calcInput.deliveryCharge ?? 0) };
    }
    const freightRate = freightTaxRateFromLines(
      calcInput.lines.map((row) => ({ taxRate: row.taxRate }))
    );
    const freightAmount = round2(calcInput.deliveryCharge ?? 0);
    const tax =
      gstSplit === "IGST"
        ? igstFromTaxable(freightAmount, freightRate)
        : intraStateGstFromTaxable(freightAmount, freightRate).taxAmount;
    return { tax: round2(tax), amount: round2(freightAmount + tax) };
  }

  const docLines = documentLines ?? quoteDocumentLineResults(calcInput);
  const row = docLines[lineIndex];
  if (!row) {
    const fallback = quoteLineAmounts(line, calcInput.withGst);
    return { tax: fallback.tax, amount: fallback.amount };
  }
  return {
    tax: calcInput.withGst ? round2(row.taxAmount) : 0,
    amount: round2(row.lineTotal),
  };
}

/** Layout units tuned to `@react-pdf/renderer` quote PDF (letterhead + fixed footer). */
const QUOTE_PDF_FIRST_PAGE_BODY_UNITS = 24;
const QUOTE_PDF_NEXT_PAGE_BODY_UNITS = 20;
const QUOTE_PDF_HEADER_INTRO_UNITS = 5;
/** Totals, amount in words, tax analysis (`wrap={false}`). */
const QUOTE_PDF_TOTALS_BLOCK_UNITS = 5;
/** Closing + signature + stamp kept together (`wrap={false}`). */
const QUOTE_PDF_CLOSING_SIGNATURE_BLOCK_UNITS = 8;

function quotePreviewTermsUnits(termsText?: string | null): number {
  const termsLines = (termsText || "")
    .split("\n")
    .filter((line) => line.trim()).length;
  return termsLines > 0 ? 2 + termsLines : 0;
}

function quotePreviewClosingUnits(closingText?: string | null): number {
  const closing = (closingText || "").trim() || QUOTE_CLOSING;
  const closingExtra = Math.ceil(closing.length / 360);
  return QUOTE_PDF_CLOSING_SIGNATURE_BLOCK_UNITS + closingExtra;
}

function quotePreviewTotalsTermsUnits(termsText?: string | null): number {
  return QUOTE_PDF_TOTALS_BLOCK_UNITS + quotePreviewTermsUnits(termsText);
}

export type QuotePreviewPaginationPlan = {
  pageCount: number;
  firstPageTableRowCount: number;
  totalsOnFirstPage: boolean;
  /** Terms follow totals on page 1 in PDF — not with closing on page 2. */
  termsOnFirstPage: boolean;
  closingOnFirstPage: boolean;
};

/** Mirrors react-pdf flow: table rows, then totals block, then closing/signature (`wrap={false}`). */
export function planQuotePreviewPagination(input: {
  tableLineCount: number;
  termsText?: string | null;
  closingText?: string | null;
}): QuotePreviewPaginationPlan {
  const tableRows = Math.max(0, input.tableLineCount);
  const totalsTermsUnits = quotePreviewTotalsTermsUnits(input.termsText);
  const closingUnits = quotePreviewClosingUnits(input.closingText);
  const headerIntro = QUOTE_PDF_HEADER_INTRO_UNITS;
  const firstCap = QUOTE_PDF_FIRST_PAGE_BODY_UNITS;

  const mainOnFirst = headerIntro + tableRows + totalsTermsUnits;
  const allOnFirst = mainOnFirst + closingUnits;

  const termsOnFirstWhenTotalsOnFirst = quotePreviewTermsUnits(input.termsText) > 0;

  if (allOnFirst <= firstCap) {
    return {
      pageCount: 1,
      firstPageTableRowCount: tableRows,
      totalsOnFirstPage: true,
      termsOnFirstPage: termsOnFirstWhenTotalsOnFirst,
      closingOnFirstPage: true,
    };
  }
  if (mainOnFirst <= firstCap) {
    return {
      pageCount: 2,
      firstPageTableRowCount: tableRows,
      totalsOnFirstPage: true,
      termsOnFirstPage: termsOnFirstWhenTotalsOnFirst,
      closingOnFirstPage: false,
    };
  }
  if (headerIntro + tableRows <= firstCap) {
    const trailingUnits = totalsTermsUnits + closingUnits;
    const pageCount =
      trailingUnits <= QUOTE_PDF_NEXT_PAGE_BODY_UNITS ? 2 : 3;
    return {
      pageCount,
      firstPageTableRowCount: tableRows,
      totalsOnFirstPage: false,
      termsOnFirstPage: false,
      closingOnFirstPage: false,
    };
  }

  const firstPageTableRowCount = Math.max(0, firstCap - headerIntro);
  let pageCount = 1;
  let remainder = tableRows - firstPageTableRowCount + totalsTermsUnits + closingUnits;
  let capacity = QUOTE_PDF_NEXT_PAGE_BODY_UNITS;
  while (remainder > capacity) {
    remainder -= capacity;
    pageCount += 1;
    capacity = QUOTE_PDF_NEXT_PAGE_BODY_UNITS;
  }
  if (remainder > 0) pageCount += 1;

  return {
    pageCount: Math.max(2, pageCount),
    firstPageTableRowCount,
    totalsOnFirstPage: false,
    termsOnFirstPage: false,
    closingOnFirstPage: false,
  };
}

export function estimateQuoteDocumentPageCount(input: {
  tableLineCount: number;
  termsText?: string | null;
  closingText?: string | null;
}): number {
  return planQuotePreviewPagination(input).pageCount;
}

export function formatQuotePreviewPageLabel(pageCount: number): string {
  return formatQuotePreviewPageLabelAt(1, pageCount);
}

export function formatQuotePreviewPageLabelAt(page: number, pageCount: number): string {
  const total = Math.max(1, pageCount);
  const current = Math.min(Math.max(1, page), total);
  return `Page ${current} of ${total}`;
}

/** Table rows rendered on PDF page 1 (matches `planQuotePreviewPagination`). */
export function quotePreviewTableRowsOnFirstPage(input: {
  tableLineCount: number;
  termsText?: string | null;
  closingText?: string | null;
}): number {
  return planQuotePreviewPagination(input).firstPageTableRowCount;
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