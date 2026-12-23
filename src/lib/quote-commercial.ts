import { INDIAN_STATES } from "@/lib/states";

export const MAX_QUOTE_NAME_LENGTH = 150;
export const MAX_BUYER_COMPANY_LENGTH = 150;
export const MAX_BUYER_ADDRESS_LENGTH = 400;

export type QuoteLegacyTextFields = {
  quoteName?: string | null;
  buyerCompany?: string | null;
  buyerAddress?: string | null;
};

const LEGACY_TEXT_KEYS = [
  "quoteName",
  "buyerCompany",
  "buyerAddress",
] as const satisfies readonly (keyof QuoteLegacyTextFields)[];

function legacyTextMax(key: (typeof LEGACY_TEXT_KEYS)[number]): number {
  if (key === "buyerAddress") return MAX_BUYER_ADDRESS_LENGTH;
  return key === "quoteName" ? MAX_QUOTE_NAME_LENGTH : MAX_BUYER_COMPANY_LENGTH;
}

/** True when a save body still needs the stored legacy text before schema validation. */
export function quoteUpdateBodyNeedsLegacyTextLookup(
  body: Record<string, unknown>
): boolean {
  for (const key of LEGACY_TEXT_KEYS) {
    const value = body[key];
    if (typeof value === "string" && value.length > legacyTextMax(key)) {
      return true;
    }
  }
  return false;
}

/** Drop unchanged over-limit text fields so full PUT/PATCH bodies with legacy DB values still parse. */
export function stripUnchangedLegacyQuoteTextFields(
  body: Record<string, unknown>,
  existing: QuoteLegacyTextFields | null | undefined
): Record<string, unknown> {
  if (!existing) return body;
  const next = { ...body };
  for (const key of LEGACY_TEXT_KEYS) {
    if (!(key in next)) continue;
    const incoming = next[key];
    if (incoming === undefined) continue;
    const incomingStr =
      incoming === null ? "" : typeof incoming === "string" ? incoming : null;
    if (incomingStr === null) continue;
    const max = legacyTextMax(key);
    if (incomingStr.length <= max) continue;
    const existingRaw = existing[key];
    const existingStr =
      existingRaw === null || existingRaw === undefined
        ? ""
        : String(existingRaw);
    if (incomingStr === existingStr) {
      delete next[key];
    }
  }
  return next;
}
import {
  normalizeWarrantyService,
  normalizeWarrantyUnit,
  type WarrantyService,
  type WarrantyUnit,
} from "@/lib/quote-warranty";

export type CommercialTerms = {
  paymentTerms: string;
  /** Empty means the quote does not state a validity. */
  validity: string;
  /** Empty means delivery was not specified. */
  delivery: string;
  extra: string[];
};

const PAYMENT_RE = /^payment terms:\s*(.*)$/i;
const VALIDITY_RE = /^validity:\s*(.*)$/i;
const DELIVERY_RE = /^delivery:\s*(.*)$/i;

export function parseCommercialTerms(
  termsText: string | null | undefined,
  _fallbackPayment = "Against Delivery"
): CommercialTerms {
  const lines = String(termsText ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  let paymentTerms = "";
  let validity = "";
  let delivery = "";
  const extra: string[] = [];
  for (const line of lines) {
    const payment = line.match(PAYMENT_RE);
    if (payment) {
      paymentTerms = normalizeNotSpecified(payment[1]);
      continue;
    }
    const validityMatch = line.match(VALIDITY_RE);
    if (validityMatch) {
      validity = normalizeNotSpecified(validityMatch[1]);
      continue;
    }
    const deliveryMatch = line.match(DELIVERY_RE);
    if (deliveryMatch) {
      delivery = normalizeNotSpecified(deliveryMatch[1]);
      continue;
    }
    extra.push(line);
  }
  return {
    paymentTerms,
    validity,
    delivery,
    extra,
  };
}

function normalizeNotSpecified(raw: string): string {
  const value = raw.trim();
  if (!value || /^not specified$/i.test(value)) return "";
  return value;
}

const DURATION_UNIT =
  "(?:working\\s+)?(?:day|days|week|weeks|month|months|year|years|hour|hours)";

/** Reject negative or zero duration strings; null when valid or empty. */
export function validateQuoteValidity(validity: string): string | null {
  const value = validity.trim();
  if (!value) return null;

  if (new RegExp(`^-\\s*\\d+(?:\\.\\d+)?\\s*(?:${DURATION_UNIT})?\\s*$`, "i").test(value)) {
    return "Validity must be a positive duration (e.g. 15 days)";
  }
  if (new RegExp(`(?:^|\\s)-\\s*\\d+(?:\\.\\d+)?\\s*(?:${DURATION_UNIT})?`, "i").test(value)) {
    return "Validity must be a positive duration (e.g. 15 days)";
  }
  if (new RegExp(`\\b0+(?:\\.0+)?\\s*${DURATION_UNIT}\\b`, "i").test(value)) {
    return "Validity must be greater than 0 (e.g. 15 days)";
  }
  if (/^0+(?:\.0+)?\s*$/.test(value)) {
    return "Validity must be greater than 0 (e.g. 15 days)";
  }
  return null;
}

/** Block PATCH when validity is being changed to an invalid value (legacy invalid unchanged is allowed). */
export function quoteValidityTermsPatchError(
  existingTermsText: string | null | undefined,
  nextTermsText: string,
  fallbackPayment = "Against Delivery"
): string | null {
  const existing = parseCommercialTerms(existingTermsText, fallbackPayment);
  const next = parseCommercialTerms(nextTermsText, fallbackPayment);
  if (next.validity.trim() === existing.validity.trim()) return null;
  return validateQuoteValidity(next.validity);
}

function mentionedCommercialValue(raw: string): string {
  return normalizeNotSpecified(raw);
}

export function composeCommercialTerms(terms: CommercialTerms): string {
  const paymentTerms = mentionedCommercialValue(terms.paymentTerms);
  const validity = mentionedCommercialValue(terms.validity);
  const delivery = mentionedCommercialValue(terms.delivery);
  const lines = [
    paymentTerms ? `Payment Terms: ${paymentTerms}` : "",
    validity ? `Validity: ${validity}` : "",
    delivery ? `Delivery: ${delivery}` : "",
    ...terms.extra.map((line) => line.trim()).filter(Boolean),
  ].filter(Boolean);
  return lines.join("\n");
}

/** Terms shown on preview/PDF: drop blank payment, validity, and delivery lines. */
export function visibleQuoteTerms(
  termsText: string | null | undefined
): string {
  return composeCommercialTerms(parseCommercialTerms(termsText));
}

export type WarrantyAsk = {
  qty: number;
  unit: WarrantyUnit;
  service: WarrantyService;
};

export type DeliveryAsk = {
  /** Human-readable phrase for the quote delivery field — spaces preserved. */
  label: string;
};

function deliveryPhraseBeforeIndex(source: string, index: number) {
  return source.slice(Math.max(0, index - 80), index);
}

/** Pull a delivery timeline from RFQ text (distinct from warranty). */
export function extractDeliveryAsk(text: string | null | undefined): DeliveryAsk | null {
  const source = String(text ?? "");
  if (!source.trim()) return null;
  const match = source.match(
    /\b(?:deliver(?:y|ed)?|dispatch|ship(?:ment)?|supply)\b[^.\n]{0,60}?\b(\d+(?:\.\d+)?)\s*-?\s*(day|days|week|weeks)\b/i
  );
  if (!match?.[1]) {
    const within = source.match(
      /\bwithin\s+(\d+(?:\.\d+)?)\s*-?\s*(day|days|week|weeks)\b/i
    );
    if (!within?.[1]) return null;
    const idx = within.index ?? 0;
    if (!/\bdeliver/i.test(deliveryPhraseBeforeIndex(source, idx)) && !/\bdeliver/i.test(source)) {
      return null;
    }
    const qty = Math.round(Number(within[1]));
    if (!Number.isFinite(qty) || qty <= 0) return null;
    const unit = within[2].toLowerCase().startsWith("week") ? "weeks" : "days";
    const label = unit === "weeks" ? `Within ${qty} weeks` : `Within ${qty} days`;
    return { label };
  }
  const qty = Math.round(Number(match[1]));
  if (!Number.isFinite(qty) || qty <= 0) return null;
  const unit = match[2].toLowerCase().startsWith("week") ? "weeks" : "days";
  const label = unit === "weeks" ? `Within ${qty} weeks` : `Within ${qty} days`;
  return { label };
}

/** Pull a warranty duration from RFQ text. Returns null when none is stated. */
export function extractWarrantyAsk(text: string | null | undefined): WarrantyAsk | null {
  const source = String(text ?? "");
  if (!source.trim()) return null;
  if (extractDeliveryAsk(source)) return null;
  const match = source.match(
    /(\d+(?:\.\d+)?)\s*-?\s*(year|years|yr|yrs|month|months|mon|day|days)\b/i
  );
  if (!match) {
    if (!/\bwarranty\b/i.test(source)) return null;
    return null;
  }
  const idx = match.index ?? 0;
  const before = deliveryPhraseBeforeIndex(source, idx);
  if (/day|days/i.test(match[2]) && /\bdeliver/i.test(before) && !/\bwarranty\b/i.test(before)) {
    return null;
  }
  const qty = Math.round(Number(match[1]));
  if (!Number.isFinite(qty) || qty <= 0) return null;
  const unit = normalizeWarrantyUnit(match[2]);
  let service: WarrantyService = "";
  if (/\bon-?site\b/i.test(source) && /\boff-?site\b/i.test(source)) service = "both";
  else if (/\bon-?site\b/i.test(source)) service = "onsite";
  else if (/\boff-?site\b/i.test(source)) service = "offsite";
  else service = normalizeWarrantyService("");
  return { qty: Math.min(9999, qty), unit, service };
}

export function rfqMentionsWarranty(text: string | null | undefined): boolean {
  return /\bwarranty\b/i.test(String(text ?? ""));
}

/** Longest Indian state name found in free text, if any. */
export function extractIndianState(text: string | null | undefined): string | null {
  const haystack = String(text ?? "").toLowerCase();
  if (!haystack.trim()) return null;
  const ordered = [...INDIAN_STATES].sort((a, b) => b.length - a.length);
  for (const state of ordered) {
    if (haystack.includes(state.toLowerCase())) return state;
  }
  return null;
}
