import { getSellerStateCode } from "@/lib/company";
import { liveQuoteTotalsFromLines } from "@/lib/quote-autosave-payload";

export type QuoteListGrandTotalLine = {
  qty: number;
  unitPrice: number;
  taxRate: number;
  discountPercent: number;
  taxInclusive: boolean;
};

export type QuoteListGrandTotalQuote = {
  grandTotal: number;
  withGst: boolean;
  buyerState: string;
  buyerGstin: string;
  gstMode: "AUTO" | "CGST_SGST" | "IGST";
  deliveryCharge: number;
  discountPercent: number;
  discountAmount: number;
  otherTaxAmount: number;
  manualOverrides: unknown;
  subtotal: number;
  gstAmount: number;
  lineItems: QuoteListGrandTotalLine[];
};

function manualOverridesRecord(raw: unknown): Record<string, boolean | number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, boolean | number>;
}

/** Read-time grand total for the quotes list (matches editor/preview calculation). */
export function quoteListDisplayGrandTotal(quote: QuoteListGrandTotalQuote): number {
  if (!quote.lineItems.length) {
    return quote.grandTotal;
  }
  try {
    const calc = liveQuoteTotalsFromLines(
      {
        lineItems: quote.lineItems.map((line) => ({
          qty: line.qty,
          unitPrice: line.unitPrice,
          taxRate: line.taxRate,
          discountPercent: line.discountPercent,
          taxInclusive: line.taxInclusive,
        })),
        withGst: quote.withGst,
        buyerState: quote.buyerState,
        buyerGstin: quote.buyerGstin,
        gstMode: quote.gstMode,
        deliveryCharge: quote.deliveryCharge,
        discountPercent: quote.discountPercent,
        discountAmount: quote.discountAmount,
        otherTaxAmount: quote.otherTaxAmount,
        manualOverrides: manualOverridesRecord(quote.manualOverrides),
        subtotal: quote.subtotal,
        gstAmount: quote.gstAmount,
      },
      getSellerStateCode()
    );
    return calc.grandTotal;
  } catch {
    return quote.grandTotal;
  }
}