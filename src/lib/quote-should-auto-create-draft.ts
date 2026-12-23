import { DEFAULT_QUOTE_UNIT, normalizeQuoteUnit } from "@/lib/quote-format";
import { quoteLineHasContent } from "@/lib/quote-line-content";

/** Default GST % on a blank new-quote line row (matches `emptyQuote()` in quote-builder). */
const PRISTINE_DEFAULT_LINE_TAX_RATE = 18;

export type ShouldAutoCreateNewQuoteDraftLine = {
  productId?: string | null;
  description?: string | null;
  aliasName?: string | null;
  unitPrice?: number;
  qty?: number;
  unit?: string;
  taxRate?: number;
  hsnCode?: string | null;
  discountPercent?: number;
  customItem?: boolean;
  costPrice?: number | null;
};

export type ShouldAutoCreateNewQuoteDraftInput = {
  quoteId?: string | null;
  rfqId?: string | null;
  quoteName?: string | null;
  buyerName?: string | null;
  buyerCompany?: string | null;
  buyerEmail?: string | null;
  buyerPhone?: string | null;
  buyerState?: string | null;
  buyerAddress?: string | null;
  buyerGstin?: string | null;
  deliveryCharge?: number;
  discountPercent?: number;
  discountAmount?: number;
  otherTaxAmount?: number;
  otherTaxLabel?: string | null;
  notes?: string | null;
  lineItems: readonly ShouldAutoCreateNewQuoteDraftLine[];
};

function trimmed(value?: string | null): string {
  return (value ?? "").trim();
}

function buyerFieldsTouched(input: ShouldAutoCreateNewQuoteDraftInput): boolean {
  return Boolean(
    trimmed(input.buyerName) ||
      trimmed(input.buyerCompany) ||
      trimmed(input.buyerEmail) ||
      trimmed(input.buyerPhone) ||
      trimmed(input.buyerState) ||
      trimmed(input.buyerAddress) ||
      trimmed(input.buyerGstin)
  );
}

function quoteAdjustmentsTouched(input: ShouldAutoCreateNewQuoteDraftInput): boolean {
  return (
    (input.deliveryCharge ?? 0) > 0 ||
    (input.discountPercent ?? 0) > 0 ||
    (input.discountAmount ?? 0) > 0 ||
    (input.otherTaxAmount ?? 0) > 0 ||
    Boolean(trimmed(input.otherTaxLabel)) ||
    Boolean(trimmed(input.notes))
  );
}

function lineRowTouched(line: ShouldAutoCreateNewQuoteDraftLine): boolean {
  if (line.productId) return true;
  if (quoteLineHasContent(line)) return true;
  if ((line.unitPrice ?? 0) > 0) return true;
  if (line.customItem) return true;
  if (line.costPrice != null && line.costPrice > 0) return true;
  if (trimmed(line.hsnCode)) return true;
  if ((line.discountPercent ?? 0) > 0) return true;
  const qty = line.qty ?? 1;
  if (!Number.isFinite(qty) || qty !== 1) return true;
  const unit = normalizeQuoteUnit(line.unit ?? DEFAULT_QUOTE_UNIT);
  if (unit !== normalizeQuoteUnit(DEFAULT_QUOTE_UNIT)) return true;
  const taxRate = line.taxRate ?? PRISTINE_DEFAULT_LINE_TAX_RATE;
  if (taxRate !== PRISTINE_DEFAULT_LINE_TAX_RATE) return true;
  return false;
}

/**
 * When false for a new quote (no persisted id), autosave, unload, and implicit saves
 * must not POST /api/quotes. Existing quotes always return true (predicate is unused).
 */
export function shouldAutoCreateNewQuoteDraft(
  input: ShouldAutoCreateNewQuoteDraftInput
): boolean {
  if (trimmed(input.quoteId)) return true;
  if (trimmed(input.rfqId)) return true;
  if (trimmed(input.quoteName)) return true;
  if (buyerFieldsTouched(input)) return true;
  if (quoteAdjustmentsTouched(input)) return true;
  const lines = input.lineItems ?? [];
  if (lines.length > 1) return true;
  for (const line of lines) {
    if (lineRowTouched(line)) return true;
  }
  return false;
}

/** Editor form slice passed to {@link shouldAutoCreateNewQuoteDraftFromForm}. */
export type ShouldAutoCreateNewQuoteDraftForm = {
  id?: string;
  quoteName: string;
  buyerName: string;
  buyerCompany: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerState: string;
  buyerAddress: string;
  buyerGstin: string;
  deliveryCharge: number;
  discountPercent: number;
  discountAmount: number;
  otherTaxAmount: number;
  otherTaxLabel: string;
  notes: string;
  lineItems: readonly ShouldAutoCreateNewQuoteDraftLine[];
};

/** Whether the quote editor may persist a new quote (POST) from current form state. */
export function shouldAutoCreateNewQuoteDraftFromForm(
  form: ShouldAutoCreateNewQuoteDraftForm,
  rfqId?: string | null
): boolean {
  return shouldAutoCreateNewQuoteDraft({
    quoteId: form.id,
    rfqId,
    quoteName: form.quoteName,
    buyerName: form.buyerName,
    buyerCompany: form.buyerCompany,
    buyerEmail: form.buyerEmail,
    buyerPhone: form.buyerPhone,
    buyerState: form.buyerState,
    buyerAddress: form.buyerAddress,
    buyerGstin: form.buyerGstin,
    deliveryCharge: form.deliveryCharge,
    discountPercent: form.discountPercent,
    discountAmount: form.discountAmount,
    otherTaxAmount: form.otherTaxAmount,
    otherTaxLabel: form.otherTaxLabel,
    notes: form.notes,
    lineItems: form.lineItems,
  });
}