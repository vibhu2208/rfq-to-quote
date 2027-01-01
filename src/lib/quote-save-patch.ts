import {
  composeCommercialTerms,
  parseCommercialTerms,
  type CommercialTerms,
} from "@/lib/quote-commercial";

export type QuotePatchAckContext = {
  sent: Record<string, unknown>;
  serverSaved?: Record<string, unknown>;
  commercialFieldBases?: CommercialFieldBases;
  acknowledged: Record<string, unknown>;
};

export type CommercialSubField = "paymentTerms" | "validity" | "delivery";
export type CommercialFieldBases = Partial<Record<CommercialSubField, string>>;

const COMMERCIAL_SUB_FIELDS: CommercialSubField[] = [
  "paymentTerms",
  "validity",
  "delivery",
];

/** Keys eligible for partial quote PATCH (autosave). */
export const QUOTE_PATCH_KEYS = [
  "buyerName",
  "buyerCompany",
  "buyerEmail",
  "buyerPhone",
  "buyerState",
  "buyerAddress",
  "buyerGstin",
  "withGst",
  "showHsn",
  "showUnit",
  "gstMode",
  "deliveryCharge",
  "discountPercent",
  "discountAmount",
  "otherTaxAmount",
  "otherTaxLabel",
  "notes",
  "quoteNumber",
  "quoteName",
  "introText",
  "termsText",
  "closingText",
  "quoteDate",
  "status",
  "manualOverrides",
  "subtotal",
  "gstAmount",
  "grandTotal",
  "lineItems",
] as const;

export type QuotePatchKey = (typeof QUOTE_PATCH_KEYS)[number];

function stableJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

/** Canonical comparison for field-level PATCH conflict checks. */
export function normalizeQuotePatchFieldValue(
  key: string,
  value: unknown
): unknown {
  if (value == null) return null;

  if (value instanceof Date) {
    value = value.toISOString();
  }

  const asObj = value as { toString?: () => string; constructor?: { name?: string } };
  if (
    typeof value === "object" &&
    asObj.constructor?.name === "Decimal" &&
    typeof asObj.toString === "function"
  ) {
    value = Number(asObj.toString());
  }

  if (key === "quoteDate" && typeof value === "string") {
    const datePart = value.trim().slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : value.trim();
  }

  if (key === "buyerGstin" && typeof value === "string") {
    const trimmed = value.trim().toUpperCase();
    return trimmed === "" ? null : trimmed;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }

  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "boolean") return value;
  return value;
}

export function quotePatchFieldValuesEqual(
  key: string,
  a: unknown,
  b: unknown
): boolean {
  return (
    stableJson(normalizeQuotePatchFieldValue(key, a)) ===
    stableJson(normalizeQuotePatchFieldValue(key, b))
  );
}

/**
 * Build a partial save body containing only fields that differ from the last persisted payload.
 */
export function diffQuoteSavePayload(
  prev: Record<string, unknown>,
  next: Record<string, unknown>
): Record<string, unknown> | null {
  const patch: Record<string, unknown> = {};
  for (const key of QUOTE_PATCH_KEYS) {
    if (!(key in next) && !(key in prev)) continue;
    if (stableJson(prev[key]) !== stableJson(next[key])) {
      patch[key] = next[key];
    }
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

/** Merge a partial PATCH body into a persisted-payload baseline (at send time). */
export function mergeQuotePatchBaseline(
  baseline: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...baseline };
  for (const key of Object.keys(patch)) {
    if ((QUOTE_PATCH_KEYS as readonly string[]).includes(key)) {
      merged[key] = patch[key];
    }
  }
  return merged;
}

/**
 * Returns true when an in-flight save response must not overwrite newer local editor state.
 */
export function shouldIgnoreStaleQuoteSave(
  generationAtRequest: number,
  currentGeneration: number
): boolean {
  return currentGeneration !== generationAtRequest;
}

/** Per-field base values (last server-acknowledged) sent with PATCH for conflict checks. */
/** Baseline after load — same normalization as server field-level conflict checks. */
export function buildQuoteHydrationBaseline(
  payload: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(payload)) {
    if ((QUOTE_PATCH_KEYS as readonly string[]).includes(key)) {
      out[key] = normalizeQuotePatchFieldValue(key, payload[key]);
    } else {
      out[key] = payload[key];
    }
  }
  return out;
}

export function buildQuoteFieldBases(
  acknowledged: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const bases: Record<string, unknown> = {};
  for (const key of Object.keys(patch)) {
    if ((QUOTE_PATCH_KEYS as readonly string[]).includes(key)) {
      bases[key] = acknowledged[key];
    }
  }
  return bases;
}

export function buildCommercialFieldBases(
  acknowledgedTermsText: string | null | undefined,
  patchTermsText: string | null | undefined,
  fallbackPayment = "Against Delivery"
): CommercialFieldBases | undefined {
  if (patchTermsText == null) return undefined;
  const ack = parseCommercialTerms(acknowledgedTermsText, fallbackPayment);
  const next = parseCommercialTerms(patchTermsText, fallbackPayment);
  const bases: CommercialFieldBases = {};
  for (const key of COMMERCIAL_SUB_FIELDS) {
    if (ack[key] !== next[key]) {
      bases[key] = ack[key];
    }
  }
  return Object.keys(bases).length > 0 ? bases : undefined;
}

export function mergeCommercialTermsSubfields(
  existingTermsText: string | null | undefined,
  patchTermsText: string,
  commercialFieldBases: CommercialFieldBases,
  fallbackPayment = "Against Delivery"
): string {
  const existing = parseCommercialTerms(existingTermsText, fallbackPayment);
  const patch = parseCommercialTerms(patchTermsText, fallbackPayment);
  const merged: CommercialTerms = {
    paymentTerms: existing.paymentTerms,
    validity: existing.validity,
    delivery: existing.delivery,
    extra: patch.extra.length ? patch.extra : existing.extra,
  };
  for (const key of COMMERCIAL_SUB_FIELDS) {
    if (key in commercialFieldBases) {
      merged[key] = patch[key];
    }
  }
  return composeCommercialTerms(merged);
}

export function detectCommercialFieldConflicts(
  existingTermsText: string | null | undefined,
  patchTermsText: string,
  commercialFieldBases: CommercialFieldBases,
  fallbackPayment = "Against Delivery"
): CommercialSubField[] {
  const existing = parseCommercialTerms(existingTermsText, fallbackPayment);
  const patch = parseCommercialTerms(patchTermsText, fallbackPayment);
  const conflicts: CommercialSubField[] = [];
  for (const key of COMMERCIAL_SUB_FIELDS) {
    if (!(key in commercialFieldBases)) continue;
    const base = commercialFieldBases[key] ?? "";
    const db = existing[key];
    const neu = patch[key];
    if (neu === db) continue;
    if (db === base) continue;
    conflicts.push(key);
  }
  return conflicts;
}

/** Prefer client bases; otherwise derive from acked termsText + patch body. */
export function resolveCommercialFieldBasesForTermsPatch(
  patchTermsText: string,
  options: {
    commercialFieldBases?: CommercialFieldBases;
    ackTermsText?: string | null;
    fallbackPayment?: string;
  }
): CommercialFieldBases | undefined {
  const explicit = options.commercialFieldBases;
  if (explicit && Object.keys(explicit).length > 0) {
    return explicit;
  }
  if (typeof options.ackTermsText !== "string") {
    return undefined;
  }
  return buildCommercialFieldBases(
    options.ackTermsText,
    patchTermsText,
    options.fallbackPayment
  );
}

export function buildQuotePatchEnvelope(
  acknowledged: Record<string, unknown>,
  patch: Record<string, unknown>,
  fallbackPayment = "Against Delivery"
): {
  fieldBases: Record<string, unknown>;
  commercialFieldBases?: CommercialFieldBases;
} {
  const fieldBases = buildQuoteFieldBases(acknowledged, patch);
  const commercialFieldBases =
    typeof patch.termsText === "string"
      ? resolveCommercialFieldBasesForTermsPatch(patch.termsText, {
          ackTermsText:
            (typeof fieldBases.termsText === "string"
              ? fieldBases.termsText
              : acknowledged.termsText) as string | undefined,
          fallbackPayment,
        })
      : undefined;
  return { fieldBases, commercialFieldBases };
}

/**
 * After a successful PATCH, advance per-field ack from the server (or sent values)
 * so the next fieldBases match what is actually persisted — including when the
 * user kept typing during the in-flight request.
 */
export function mergeQuotePatchAcknowledgement(
  acknowledged: Record<string, unknown>,
  sent: Record<string, unknown>,
  current: Record<string, unknown>,
  serverSaved?: Record<string, unknown>
): Record<string, unknown> {
  let next = { ...acknowledged };
  for (const key of Object.keys(sent)) {
    const persisted =
      key === "lineItems" || key === "termsText"
        ? sent[key]
        : serverSaved && key in serverSaved
          ? serverSaved[key]
          : sent[key];
    next = mergeQuotePatchBaseline(next, { [key]: persisted });
  }
  const hydrated = buildQuoteHydrationBaseline(next);
  const currentHydrated = buildQuoteHydrationBaseline(current);
  if (stableJson(hydrated) === stableJson(currentHydrated)) {
    return currentHydrated;
  }
  return hydrated;
}

function commercialExtrasEqual(a: string[], b: string[]): boolean {
  return stableJson(a) === stableJson(b);
}

/**
 * After a PATCH ack, apply server-merged commercial sub-fields into local editor
 * state for sub-fields the user has not changed since the request was sent.
 */
export function reconcileCommercialTermsFromPatchAck(
  local: CommercialTerms,
  sentTermsText: string,
  serverTermsText: string,
  _commercialFieldBases?: CommercialFieldBases,
  fallbackPayment = "Against Delivery"
): CommercialTerms | null {
  const sent = parseCommercialTerms(sentTermsText, fallbackPayment);
  const server = parseCommercialTerms(serverTermsText, fallbackPayment);
  const next: CommercialTerms = { ...local };
  let changed = false;

  for (const key of COMMERCIAL_SUB_FIELDS) {
    if (local[key] === server[key]) continue;
    if (local[key] !== sent[key]) continue;
    next[key] = server[key];
    changed = true;
  }

  if (
    commercialExtrasEqual(local.extra, sent.extra) &&
    !commercialExtrasEqual(server.extra, local.extra)
  ) {
    next.extra = server.extra;
    changed = true;
  }

  return changed ? next : null;
}

type QuoteLinePayload = {
  sortOrder?: number;
  id?: string;
  discountPercent?: number;
  qty?: number;
  unitPrice?: number;
};

function lineSortKey(line: QuoteLinePayload, index: number): number {
  return line.sortOrder ?? index;
}

/**
 * Merge server line rows into editor state without dropping in-flight per-line edits.
 * When local still matches what we sent, accept the server row (other tab / merge).
 * When local diverged from sent, keep the editor value.
 */
export function reconcileLineItemsFromPatchAck(
  localLines: QuoteLinePayload[],
  sentLines: QuoteLinePayload[],
  serverLines: QuoteLinePayload[]
): QuoteLinePayload[] | null {
  if (serverLines.length === 0) return null;
  const sentByOrder = new Map<number, QuoteLinePayload>();
  sentLines.forEach((line, i) => sentByOrder.set(lineSortKey(line, i), line));
  const changed = false;
  const next = localLines.map((local, i) => {
    const key = lineSortKey(local, i);
    const sent = sentByOrder.get(key);
    const server =
      serverLines.find((l, j) => lineSortKey(l, j) === key) ?? serverLines[i];
    if (!sent || !server) return local;

    const merged = { ...local };
    const fields: Array<keyof Pick<QuoteLinePayload, "discountPercent" | "qty" | "unitPrice">> = [
      "discountPercent",
      "qty",
      "unitPrice",
    ];
    for (const field of fields) {
      const localVal = local[field];
      const sentVal = sent[field];
      const serverVal = server[field];
      if (localVal === serverVal) continue;
      if (localVal !== sentVal) continue;
      if (sentVal === serverVal) continue;
      // Server row regressed versus the in-flight PATCH — keep the editor value.
      continue;
    }
    return merged;
  });
  return changed ? next : null;
}

/** Apply server-merged scalar fields from a PATCH ack (excluding termsText). */
export function reconcileScalarsFromPatchAck(
  localPayload: Record<string, unknown>,
  sent: Record<string, unknown>,
  serverSaved?: Record<string, unknown>
): Record<string, unknown> | null {
  if (!serverSaved) return null;
  const patch: Record<string, unknown> = {};
  for (const key of Object.keys(sent)) {
    if (key === "termsText" || key === "lineItems") continue;
    if (!(key in serverSaved)) continue;
    const serverVal = serverSaved[key];
    const sentVal = sent[key];
    if (quotePatchFieldValuesEqual(key, serverVal, sentVal)) continue;
    if (!quotePatchFieldValuesEqual(key, localPayload[key], sentVal)) continue;
    patch[key] = normalizeQuotePatchFieldValue(key, serverVal);
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

export function detectQuoteFieldConflicts(
  existing: Record<string, unknown>,
  patch: Record<string, unknown>,
  fieldBases: Record<string, unknown> | undefined
): string[] {
  if (!fieldBases || Object.keys(fieldBases).length === 0) return [];
  const conflicts: string[] = [];
  for (const key of Object.keys(patch)) {
    if (!(key in fieldBases)) continue;
    const dbVal = existing[key];
    const baseVal = fieldBases[key];
    const newVal = patch[key];
    if (quotePatchFieldValuesEqual(key, dbVal, newVal)) continue;
    if (quotePatchFieldValuesEqual(key, dbVal, baseVal)) continue;
    conflicts.push(key);
  }
  return conflicts;
}