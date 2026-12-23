import {
  composeCommercialTerms,
  type CommercialTerms,
} from "@/lib/quote-commercial";
import { round2 } from "@/lib/accounting/money";
import {
  buildQuoteHydrationBaseline,
  diffQuoteSavePayload,
} from "@/lib/quote-save-patch";
import { hsnFieldError, sanitizeHsnInput } from "@/lib/hsn";
import {
  quoteLineDiscountDraftError,
  resolveQuoteLineDiscountInput,
  resolveQuoteLineQtyInput,
} from "@/lib/quote-line-field-validation";
import {
  calculateQuoteTotals,
  stripAdjustmentAmountOverrides,
} from "@/lib/tax";

export type QuoteAutosaveLine = {
  qty: number;
  unitPrice: number;
  taxRate: number;
  discountPercent?: number;
  taxInclusive?: boolean;
};

export type QuoteAutosaveFormSlice = {
  lineItems: QuoteAutosaveLine[];
  withGst: boolean;
  buyerState: string;
  buyerGstin?: string | null;
  gstMode: "AUTO" | "CGST_SGST" | "IGST";
  deliveryCharge: number;
  discountPercent: number;
  discountAmount: number;
  otherTaxAmount: number;
  manualOverrides: Record<string, boolean | number>;
  subtotal?: number;
  gstAmount?: number;
};

/** Totals derived synchronously from line rows (and quote adjustments), for autosave payloads. */
export function liveQuoteTotalsFromLines(
  form: QuoteAutosaveFormSlice,
  sellerState: string
) {
  const overrides = stripAdjustmentAmountOverrides({
    ...form.manualOverrides,
    gstAmount: false,
  });
  return calculateQuoteTotals({
    lines: form.lineItems.map((l) => ({
      qty: l.qty,
      unitPrice: l.unitPrice,
      taxRate: l.taxRate,
      discountPercent: l.discountPercent ?? 0,
      taxInclusive: Boolean(l.taxInclusive),
    })),
    withGst: form.withGst,
    buyerState: form.buyerState,
    buyerGstin: form.buyerGstin,
    sellerState,
    gstMode: form.gstMode,
    deliveryCharge: form.deliveryCharge,
    discountPercent: form.discountPercent,
    discountAmount: form.discountAmount,
    otherTaxAmount: form.otherTaxAmount,
    overrides,
    previous: {
      subtotal: form.manualOverrides.subtotal ? form.subtotal : undefined,
      gstAmount: form.manualOverrides.gstAmount ? form.gstAmount : undefined,
    },
  });
}

/** Merge focused line-table inputs into line rows when building a save body. */
export function lineItemsWithFocusedInput<T extends QuoteAutosaveLine>(
  lineItems: T[],
  rootId = "quote-line-table"
): T[] {
  const root = typeof document !== "undefined" ? document.getElementById(rootId) : null;
  const active = typeof document !== "undefined" ? document.activeElement : null;
  if (!root || !(active instanceof HTMLElement) || !root.contains(active)) {
    return lineItems;
  }
  const fieldId = active.getAttribute("data-line-field");
  if (!fieldId) return lineItems;
  const dash = fieldId.lastIndexOf("-");
  if (dash < 0) return lineItems;
  const field = fieldId.slice(0, dash);
  const lineIdx = Number(fieldId.slice(dash + 1));
  if (!Number.isFinite(lineIdx)) return lineItems;

  return lineItems.map((line, idx) => {
    if (idx !== lineIdx) return line;
    const next = { ...line };
    if (!(active instanceof HTMLInputElement)) return next;
    if (field === "qty") {
      const result = resolveQuoteLineQtyInput(active.value, line.qty);
      if (result.ok) next.qty = result.value;
    } else if (field === "disc") {
      const result = resolveQuoteLineDiscountInput(
        active.value,
        line.discountPercent ?? 0
      );
      if (result.ok) next.discountPercent = result.value;
    } else if (field === "price") {
      const trimmed = active.value.trim().replace(/,/g, "");
      if (trimmed) {
        const plain = Number(trimmed);
        if (Number.isFinite(plain) && plain >= 0) {
          next.unitPrice = round2(plain);
        }
      }
    } else if (field === "tax") {
      const trimmed = active.value.trim();
      if (trimmed) {
        const plain = Number(trimmed);
        if (Number.isFinite(plain) && plain >= 0) {
          next.taxRate = plain;
        }
      }
    }
    return next;
  });
}

export function commercialTermsWithFocusedInput(
  base: CommercialTerms,
  rootId = "quote-commercial"
): CommercialTerms {
  const live = { ...base };
  if (typeof document === "undefined") return live;
  const root = document.getElementById(rootId);
  const el = document.activeElement;
  if (root && el instanceof HTMLInputElement && root.contains(el)) {
    const inputs = [...root.querySelectorAll("input")];
    const idx = inputs.indexOf(el);
    if (idx === 0) live.paymentTerms = el.value;
    else if (idx === 1) live.validity = el.value;
    else if (idx === 2) live.delivery = el.value;
  }
  return live;
}

export function buildKeepalivePatchBody(
  acknowledged: Record<string, unknown>,
  body: Record<string, unknown>
): Record<string, unknown> | null {
  const patch = diffQuoteSavePayload(acknowledged, body);
  if (!patch || Object.keys(patch).length === 0) return null;
  return patch;
}

export function composeTermsFromCommercial(commercial: CommercialTerms): string {
  return composeCommercialTerms(commercial);
}

/** HSN on a line for PATCH payloads — blank is valid; malformed non-empty values are omitted. */
export function hsnCodeForAutosavePayload(
  value: string | null | undefined,
  acknowledged?: string | null
): string {
  const raw = value || "";
  const digits = sanitizeHsnInput(raw);
  if (!digits) return "";
  if (!hsnFieldError(raw)) return digits;
  const ackDigits = sanitizeHsnInput(acknowledged || "");
  if (ackDigits && !hsnFieldError(acknowledged || "")) return ackDigits;
  return "";
}

export function lineItemsHsnForAutosave<T extends { hsnCode?: string | null }>(
  lineItems: T[],
  acknowledged?: Array<{ hsnCode?: string | null }>
): T[] {
  return lineItems.map((line, index) => {
    const nextHsn = hsnCodeForAutosavePayload(
      line.hsnCode,
      acknowledged?.[index]?.hsnCode
    );
    const current = sanitizeHsnInput(line.hsnCode || "");
    if (nextHsn === current) return line;
    return { ...line, hsnCode: nextHsn };
  });
}

/** True when autosave must wait for an invalid qty/discount draft on the focused line input only. */
export function quoteLineTableBlocksAutosave(
  _lineItems: { hsnCode?: string }[],
  options?: { showHsn?: boolean; rootId?: string }
): boolean {
  const rootId = options?.rootId ?? "quote-line-table";
  if (typeof document === "undefined") return false;
  const root = document.getElementById(rootId);
  const active = document.activeElement;
  if (!root || !(active instanceof HTMLElement) || !root.contains(active)) {
    return false;
  }
  if (active.getAttribute("aria-invalid") !== "true") return false;
  if (!(active instanceof HTMLInputElement)) return false;
  const fieldId = active.getAttribute("data-line-field");
  if (!fieldId) return false;
  if (fieldId.startsWith("disc-")) {
    return quoteLineDiscountDraftError(active.value) != null;
  }
  if (fieldId.startsWith("qty-")) {
    const trimmed = active.value.trim();
    if (!trimmed) return true;
    if (/[a-z]/i.test(trimmed)) return true;
    const next = Number(trimmed);
    if (!Number.isFinite(next) || next <= 0) return true;
  }
  return false;
}

export { buildQuoteHydrationBaseline };