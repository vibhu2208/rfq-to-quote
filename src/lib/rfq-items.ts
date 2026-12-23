import { createHash } from "node:crypto";

/** One product requirement extracted from an RFQ message. */
export type RfqRequirementItem = {
  lineNumber: number;
  description: string;
  quantity: number;
  unit: string;
  brand?: string | null;
  model?: string | null;
  category?: string | null;
  code?: string | null;
  extraNotes?: string | null;
  /** Unit price from spreadsheet / document when present. */
  unitPrice?: number | null;
  taxRate?: number | null;
};

function asString(v: unknown): string {
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

function asNumber(v: unknown, fallback = 0): number {
  if (typeof v === "number" && Number.isFinite(v) && v > 0) return v;
  if (typeof v === "string") {
    const n = Number(v.replace(/,/g, "").replace(/[^\d.-]/g, ""));
    if (Number.isFinite(n) && n > 0) return n;
  }
  return fallback;
}

function normalizeItem(raw: unknown, lineNumber: number): RfqRequirementItem | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;

  const brand = asString(item.brand) || null;
  const code =
    asString(item.code) || asString(item.sku) || asString(item.productCode) || null;
  const productName = asString(item.productName) || asString(item.name);
  const descriptionField = asString(item.description);
  const named = productName || descriptionField;
  const model = asString(item.model);
  const quantity = asNumber(item.quantity, 1);
  const unit = asString(item.unit);
  const category = asString(item.category) || null;
  const unitPrice = asNumber(item.unitPrice, 0) || asNumber(item.rate, 0) || null;
  const taxRateRaw = asNumber(item.taxRate, 0);
  const taxRate = taxRateRaw > 0 ? taxRateRaw : null;
  const extraNotes =
    asString(item.extraNotes) ||
    asString(item.notes) ||
    (productName && descriptionField && descriptionField !== productName
      ? descriptionField
      : "");

  // Keep the wording the client wrote. Brand/model stay on the item for matching.
  const finalDescription = named || model || brand || code || "";
  if (!finalDescription) return null;

  return rejectQuantityLabelOnly({
    lineNumber,
    description: finalDescription,
    quantity,
    unit: unit || "pcs",
    brand,
    model: model || null,
    category,
    code,
    extraNotes: extraNotes || null,
    unitPrice: unitPrice && unitPrice > 0 ? unitPrice : null,
    taxRate,
  });
}

/** Drop trailing standalone `Qty: N` lines when the text already has multiple product lines. */
export function stripRedundantStandaloneQtyLinesFromText(rawText: string): string {
  const trimmed = rawText.trimEnd();
  if (!trimmed) return rawText;
  if (extractRequirementsFromText(trimmed).length < 2) return rawText;
  const lines = rawText.split(/\r?\n/);
  const kept = lines.filter((line) => {
    const t = line.trim();
    return !t || !STANDALONE_QTY_ONLY_LINE.test(t);
  });
  if (kept.length === lines.length) return rawText;
  return kept.join("\n").replace(/\n{3,}/g, "\n\n");
}

/**
 * Read structured requirement lines from parsedSpecs.
 * Supports new `items[]` arrays and legacy single-product specs.
 * When rawText is provided, recovers bulleted lists from the original message
 * if AI collapsed multiple products into one summary line.
 */
export function extractRfqItems(parsedSpecs: unknown, rawText?: string): RfqRequirementItem[] {
  if (!parsedSpecs || typeof parsedSpecs !== "object") {
    return rawText ? extractRequirementsFromText(rawText) : [];
  }
  const specs = parsedSpecs as Record<string, unknown>;

  const rawItems = specs.items;
  if (Array.isArray(rawItems) && rawItems.length > 0) {
    const fromSpecs = rawItems
      .map((item, i) => normalizeItem(item, i + 1))
      .filter((item): item is RfqRequirementItem => item != null);

    if (fromSpecs.length >= 2) {
      if (rawText) {
        const fromText = extractRequirementsFromText(rawText);
        if (fromText.length > fromSpecs.length) return fromText;
      }
      return fromSpecs;
    }

    if (rawText) {
      const fromText = extractRequirementsFromText(rawText);
      if (fromText.length >= 2) return fromText;
      if (fromSpecs.length === 1 && looksLikeMergedSummary(fromSpecs[0].description)) {
        return fromText.length > 0 ? fromText : fromSpecs;
      }
    }

    if (fromSpecs.length === 1) return fromSpecs;

    if (fromSpecs.length === 0 && rawText) {
      return extractRequirementsFromText(rawText);
    }
  }

  const brand = asString(specs.brand) || null;
  const description = asString(specs.description);
  const quantity = asNumber(specs.quantity, 1);
  const unit = asString(specs.unit) || "pcs";
  const parts = [brand, description].filter(Boolean);
  const finalDescription = parts.join(" ").trim();

  if (rawText) {
    const fromText = extractRequirementsFromText(rawText);
    if (fromText.length >= 2) return fromText;
    if (finalDescription && looksLikeMergedSummary(finalDescription) && fromText.length > 0) {
      return fromText;
    }
  }

  if (!finalDescription) return rawText ? extractRequirementsFromText(rawText) : [];

  return [
    {
      lineNumber: 1,
      description: finalDescription,
      quantity,
      unit,
      brand,
      category: null,
    },
  ];
}

export function requirementSearchText(item: RfqRequirementItem): string {
  return [item.brand, item.description, item.code].filter(Boolean).join(" ");
}

/** Bullet / numbered line: "• CCTV Cameras – 10 Units" */
const BULLET_QTY_LINE =
  /^\s*(?:[•●◦▪▫\-*]|\d+[.)])\s*(.+?)\s*[–—\-:]\s*(\d+(?:[.,]\d+)?)\s*(units?|pcs|pieces?|nos|sets?|(?:box|boxes)|pairs?|each|qty)?\.?\s*$/i;

/** Same pattern without leading bullet (indented sub-lines). */
const PLAIN_QTY_LINE =
  /^\s*(.+?)\s*[–—\-:]\s*(\d+(?:[.,]\d+)?)\s*(units?|pcs|pieces?|nos|sets?|(?:box|boxes)|pairs?|each|qty)?\.?\s*$/i;

/** Leading quantity: `2 x Dell 24 inch monitor`. */
const LEADING_QTY_X_LINE =
  /^\s*(\d+(?:[.,]\d+)?)\s*[×x]\s+(.+?)\s*$/i;

/** "Product name x 10" or "Product name (10 pcs)" */
const INLINE_QTY_LINE =
  /^\s*(?:[•●◦▪▫\-*]|\d+[.)])?\s*(.+?)\s*(?:[×x]|\(|qty\s*:?\s*)(\d+(?:[.,]\d+)?)\s*(units?|pcs|pieces?|nos|(?:box|boxes)|pairs?|sets?)?\)?\.?\s*$/i;

/** "CAT6 patch cord 1 m ×50" / "QA HDMI cable 3m x 5" */
const TRAILING_TIMES_QTY =
  /^\s*(?:[•●◦▪▫\-*]|\d+[.)])?\s*(.+?)\s+[×x]\s*(\d+(?:[.,]\d+)?)\s*((?:box|boxes)|pairs?|sets?|nos|pcs|pieces?|units?)?\.?\s*$/i;

/** "24-inch FHD IPS monitor, qty 15" */
const TRAILING_COMMA_QTY =
  /^\s*(?:[•●◦▪▫\-*]|\d+[.)])?\s*(.+?),\s*qty\s*:?\s*(\d+(?:[.,]\d+)?)\s*$/i;

/** "24-port patch panel 2 nos" / "- 50 pcs" */
const TRAILING_COUNT_UNIT =
  /^\s*(?:[•●◦▪▫\-*]|\d+[.)])?\s*(.+?)\s+(\d+(?:[.,]\d+)?)\s+(nos|pcs|pieces?|units?|sets?)\s*$/i;

/** "qty: 5 patch panels" */
const QTY_LABEL_LINE =
  /^\s*(?:[•●◦▪▫\-*]|\d+[.)])?\s*qty\s*:\s*(\d+(?:[.,]\d+)?)\s+(.+?)\s*$/i;

/** Whole line is only a qty label with no product (e.g. "Qty: 2", "Quantity = 5"). */
const STANDALONE_QTY_ONLY_LINE =
  /^\s*(?:qty|quantity)\s*[:=\-]?\s*\d+(?:[.,]\d+)?\s*(?:nos|pcs|pieces?|units?)?\.?\s*$/i;

const QUANTITY_LABEL_ONLY_NAME =
  /^(?:qty|quantity|nos|pcs|units?)$/i;

function isStandaloneQuantityLabelDescription(description: string): boolean {
  return QUANTITY_LABEL_ONLY_NAME.test(description.trim());
}

function rejectQuantityLabelOnly<
  T extends Omit<RfqRequirementItem, "lineNumber">,
>(parsed: T | null): T | null {
  if (!parsed) return null;
  if (isStandaloneQuantityLabelDescription(parsed.description)) return null;
  return parsed;
}

function normalizeUnit(raw: string | undefined): string {
  if (!raw) return "pcs";
  const u = raw.toLowerCase().replace(/\./g, "");
  if (u === "unit" || u === "units" || u === "nos" || u === "each") return "pcs";
  if (u === "piece" || u === "pieces" || u === "pc" || u === "pcs") return "pcs";
  if (u === "set" || u === "sets") return "set";
  if (u === "box" || u === "boxes") return "box";
  if (u === "pair" || u === "pairs") return "pair";
  if (u === "m" || u === "meter" || u === "meters" || u === "metre" || u === "metres") {
    return "meters";
  }
  return u;
}

const LENGTH_UNIT_SET = new Set([
  "m",
  "meter",
  "meters",
  "metre",
  "metres",
  "ft",
  "feet",
  "inch",
  "inches",
  "in",
  "cm",
  "mm",
]);

/**
 * `unit` must be how quantity is counted (usually pcs), not product length/size.
 * "Cat6 patch cable 2 m x40" → qty 40, unit pcs (length stays in the description).
 * "50 meters of Cat6" → qty 50, unit meters (sold by the metre).
 */
export function correctItemQuantityUnit(
  description: string | null | undefined,
  quantity: number | null | undefined,
  unit: string | null | undefined
): { quantity: number | null; unit: string | null } {
  const desc = String(description || "").trim();
  const qty =
    typeof quantity === "number" && Number.isFinite(quantity) && quantity > 0
      ? quantity
      : null;
  const normalized = unit ? normalizeUnit(unit) : null;
  const rawUnit = String(unit || "")
    .toLowerCase()
    .replace(/\./g, "")
    .trim();

  if (!normalized || !LENGTH_UNIT_SET.has(rawUnit) && normalized !== "meters") {
    return { quantity: qty, unit: normalized };
  }

  const lengthMatch = desc.match(
    /\b(\d+(?:\.\d+)?)\s*(m|meters?|metres?|ft|feet|inch(?:es)?|in|cm|mm)\b/i
  );
  const lengthNum = lengthMatch ? Number(lengthMatch[1]) : NaN;
  const xCountMatch = desc.match(/\bx\s*(\d+(?:\.\d+)?)\b/i);
  const xCount = xCountMatch ? Number(xCountMatch[1]) : NaN;
  const countedPatch =
    /\b(patch\s*cables?|patch\s*cords?)\b/i.test(desc) ||
    /\bpre[- ]?terminated\b/i.test(desc);

  // Explicit "… 2 m x40" → count of pieces.
  if (Number.isFinite(xCount)) {
    return { quantity: qty ?? xCount, unit: "pcs" };
  }
  // Qty differs from an embedded length (2 m) → that length is a spec, not the unit.
  if (qty !== null && Number.isFinite(lengthNum) && qty !== lengthNum) {
    return { quantity: qty, unit: "pcs" };
  }
  // Finished patch leads are sold as pieces even when AI says "meters".
  if (countedPatch) {
    return { quantity: qty, unit: "pcs" };
  }

  return { quantity: qty, unit: normalized };
}

function parseQty(raw: string): number {
  const n = Number(raw.replace(/,/g, "").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/** Parse qty suffixes from free-text lines (e.g. add-missing item field). */
export function parseQuantityFromDescription(text: string): {
  description: string;
  quantity: number;
  unit: string;
} {
  const trimmed = text.trim();
  if (!trimmed) return { description: "", quantity: 1, unit: "pcs" };
  const parsed = parseLine(trimmed);
  if (parsed) {
    return {
      description: parsed.description,
      quantity: parsed.quantity,
      unit: parsed.unit || "pcs",
    };
  }
  const times = trimmed.match(/(.+?)\s+[×x]\s*(\d+(?:[.,]\d+)?)\s*$/i);
  if (times) {
    return {
      description: times[1].trim(),
      quantity: parseQty(times[2]),
      unit: "pcs",
    };
  }
  return { description: trimmed, quantity: 1, unit: "pcs" };
}

function parseLine(line: string): Omit<RfqRequirementItem, "lineNumber"> | null {
  const trimmed = line.trim().replace(/\.+$/g, "");
  if (!trimmed || trimmed.length < 4) return null;
  if (STANDALONE_QTY_ONLY_LINE.test(trimmed)) return null;

  let match = trimmed.match(LEADING_QTY_X_LINE);
  if (match) {
    return rejectQuantityLabelOnly({
      description: match[2].trim(),
      quantity: parseQty(match[1]),
      unit: "pcs",
      brand: null,
      category: null,
    });
  }

  match = trimmed.match(TRAILING_TIMES_QTY);
  if (match) {
    return rejectQuantityLabelOnly({
      description: match[1].trim(),
      quantity: parseQty(match[2]),
      unit: normalizeUnit(match[3]),
      brand: null,
      category: null,
    });
  }

  match = trimmed.match(TRAILING_COMMA_QTY);
  if (match) {
    return rejectQuantityLabelOnly({
      description: match[1].trim(),
      quantity: parseQty(match[2]),
      unit: "pcs",
      brand: null,
      category: null,
    });
  }

  match = trimmed.match(QTY_LABEL_LINE);
  if (match) {
    return rejectQuantityLabelOnly({
      description: match[2].trim(),
      quantity: parseQty(match[1]),
      unit: "pcs",
      brand: null,
      category: null,
    });
  }

  match = trimmed.match(BULLET_QTY_LINE);
  if (match) {
    return rejectQuantityLabelOnly({
      description: match[1].trim(),
      quantity: parseQty(match[2]),
      unit: normalizeUnit(match[3]),
      brand: null,
      category: null,
    });
  }

  match = trimmed.match(INLINE_QTY_LINE);
  if (match && !/quotation|requirement|following|products?/i.test(match[1])) {
    return rejectQuantityLabelOnly({
      description: match[1].trim(),
      quantity: parseQty(match[2]),
      unit: normalizeUnit(match[3]),
      brand: null,
      category: null,
    });
  }

  match = trimmed.match(PLAIN_QTY_LINE);
  if (match && !/quotation|requirement|following|products?|greetings|regards/i.test(match[1])) {
    const desc = match[1].trim();
    if (desc.length >= 3 && desc.length <= 120) {
      return rejectQuantityLabelOnly({
        description: desc,
        quantity: parseQty(match[2]),
        unit: normalizeUnit(match[3]),
        brand: null,
        category: null,
      });
    }
  }

  match = trimmed.match(TRAILING_COUNT_UNIT);
  if (match) {
    return rejectQuantityLabelOnly({
      description: match[1].trim(),
      quantity: parseQty(match[2]),
      unit: normalizeUnit(match[3]),
      brand: null,
      category: null,
    });
  }

  return null;
}

const COMPOSITE_SPLIT =
  /[;,](?=\s*[^,;]+(?:,\s*qty\s*:?\s*\d+(?:[.,]\d+)?|[×x]\s*\d+(?:[.,]\d+)?|\d+\s*(?:nos|pcs|pieces?|units?)\b))/i;

/** `2 x Monitor, 1 x Printer` — comma-separated qty × product segments. */
const COMMA_LEADING_QTY_X_SPLIT = /,\s*(?=\d+\s*[×x]\s+\S)/i;

const RFQ_REQUEST_INTRO =
  /^(?:(?:need(?:ed)?|requirements?|require(?:ment)?s?|we\s+need|we\s+require|please\s+(?:quote|supply|send\s+quote\s+for)|kindly\s+(?:quote|provide)|quote\s+for|pls\s+quote|request\s+for\s+quotation|rfq|enquiry\s+for)\s*[:\-]\s*|(?:please\s+)?(?:kindly\s+)?quote(?:\s+for)?\s*[:\-]\s*)/i;

/** Remove leading RFQ request phrases (Need:, Please quote:, RFQ -, etc.) from a product line. */
export function stripQuoteIntroFromDescription(description: string): string {
  let text = description.trim();
  while (RFQ_REQUEST_INTRO.test(text)) {
    text = text.replace(RFQ_REQUEST_INTRO, "").trim();
  }
  return text;
}

const COMMERCIAL_TERMS_HINT =
  /\b(prices?|gst|delivery|warranty|within\s+\d+\s+days|inclusive|payment|terms)\b/i;

/** Peel pricing/delivery/warranty sentences that ride on the last product segment. */
function peelTrailingCommercialTerms(segment: string): string {
  const trimmed = segment.trim();
  const match = trimmed.match(
    /^(.+?(?:[×x]\s*\d+(?:[.,]\d+)?|,\s*qty\s*:?\s*\d+(?:[.,]\d+)?|\bqty\s+\d+(?:[.,]\d+)?|\d+\s*(?:nos|pcs|pieces?|units?)\b))(\s*[.]?\s+)(.+)$/i
  );
  if (!match) return trimmed;
  const tail = match[3].trim();
  if (!tail || !COMMERCIAL_TERMS_HINT.test(tail)) return trimmed;
  return match[1].trim();
}

function prepareRequirementSegment(segment: string): string {
  const peeled = peelTrailingCommercialTerms(segment.trim());
  return stripQuoteIntroFromDescription(peeled);
}

function segmentEndsWithQty(segment: string): boolean {
  const trimmed = segment.trim();
  return (
    /\b[×x]\s*\d+(?:[.,]\d+)?\s*$/i.test(trimmed) ||
    /,\s*qty\s*:?\s*\d+(?:[.,]\d+)?\s*$/i.test(trimmed) ||
    /\bqty\s+\d+(?:[.,]\d+)?\s*$/i.test(trimmed) ||
    /\d+\s*(?:nos|pcs|pieces?|units?|sets?|boxes?)\s*$/i.test(trimmed)
  );
}

/** Split `;`-separated RFQ items when earlier segments carry explicit qty and later ones are distinct products. */
function tryExpandSemicolonSeparatedLine(trimmed: string): string[] | null {
  if (!trimmed.includes(";")) return null;
  const parts = trimmed
    .split(";")
    .map((part) => prepareRequirementSegment(part))
    .filter((part) => part.length >= 4);
  if (parts.length < 2) return null;

  const qtyTerminated = parts.filter((part) => segmentEndsWithQty(part)).length;
  if (qtyTerminated === 0) return null;

  const tail = parts[parts.length - 1];
  if (!segmentEndsWithQty(tail) && COMMERCIAL_TERMS_HINT.test(tail)) return null;

  const ok = parts.every((part, index) => {
    if (parseLine(part)) return true;
    if (segmentEndsWithQty(part)) return true;
    if (index > 0 && !COMMERCIAL_TERMS_HINT.test(part)) return true;
    return false;
  });
  if (!ok) return null;
  return parts;
}

function parseDescriptionOnlySegment(line: string): Omit<RfqRequirementItem, "lineNumber"> | null {
  const trimmed = stripQuoteIntroFromDescription(line.trim());
  if (trimmed.length < 6 || COMMERCIAL_TERMS_HINT.test(trimmed)) return null;
  if (/^(?:please|kindly|thanks|regards|dear)\b/i.test(trimmed)) return null;
  if (segmentEndsWithQty(trimmed)) return null;
  return {
    description: trimmed,
    quantity: 1,
    unit: "pcs",
    brand: null,
    category: null,
  };
}

type ExpandedRequirementLine = { text: string; allowDescriptionOnly?: boolean };

function expandCompositeRequirementLines(lines: string[]): ExpandedRequirementLine[] {
  const expanded: ExpandedRequirementLine[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const semicolonParts = tryExpandSemicolonSeparatedLine(trimmed);
    if (semicolonParts) {
      for (const part of semicolonParts) {
        expanded.push({
          text: part,
          allowDescriptionOnly: !parseLine(part) && !segmentEndsWithQty(part),
        });
      }
      continue;
    }
    if (COMMA_LEADING_QTY_X_SPLIT.test(trimmed)) {
      for (const part of trimmed.split(COMMA_LEADING_QTY_X_SPLIT)) {
        const piece = prepareRequirementSegment(part);
        if (piece.length >= 4) expanded.push({ text: piece });
      }
      continue;
    }
    if (COMPOSITE_SPLIT.test(trimmed)) {
      for (const part of trimmed.split(COMPOSITE_SPLIT)) {
        const piece = prepareRequirementSegment(part);
        if (piece.length >= 4) expanded.push({ text: piece });
      }
      continue;
    }
    expanded.push({ text: prepareRequirementSegment(trimmed) });
  }
  return expanded;
}

/**
 * Deterministic extraction for structured lists in email/text RFQs.
 * Handles bullets (•), dashes, and numbered lines with qty + unit.
 */
export function extractRequirementsFromText(rawText: string): RfqRequirementItem[] {
  if (!rawText.trim()) return [];

  const lines = expandCompositeRequirementLines(rawText.split(/\r?\n/));
  const items: RfqRequirementItem[] = [];

  for (const line of lines) {
    const parsed =
      parseLine(line.text) ??
      (line.allowDescriptionOnly ? parseDescriptionOnlySegment(line.text) : null);
    if (parsed) {
      items.push({
        ...parsed,
        description: stripQuoteIntroFromDescription(parsed.description),
        lineNumber: items.length + 1,
      });
    }
  }

  return items;
}

/** True when AI collapsed many products into one summary line. */
export function looksLikeMergedSummary(description: string): boolean {
  const lower = description.toLowerCase();
  if (/\b(including|such as|following|comprising)\b/.test(lower)) return true;
  const commas = (description.match(/,/g) || []).length;
  const ands = (lower.match(/\band\b/g) || []).length;
  return description.length > 60 && (commas >= 2 || ands >= 2);
}

type LooseItem = {
  description?: string | null;
  brand?: string | null;
  quantity?: number | null;
  unit?: string | null;
  category?: string | null;
};

function withCorrectedUnit(item: LooseItem): LooseItem {
  const description = asString(item.description) || asString(item.brand) || null;
  const corrected = correctItemQuantityUnit(
    description,
    typeof item.quantity === "number" && item.quantity > 0 ? item.quantity : null,
    asString(item.unit) || null
  );
  return {
    description,
    brand: asString(item.brand) || null,
    quantity: corrected.quantity,
    unit: corrected.unit,
    category: asString(item.category) || null,
  };
}

/** Prefer structured text lines over a collapsed AI summary. */
export function resolveParsedItems(
  aiItems: LooseItem[],
  rawText: string
): LooseItem[] {
  const textItems = extractRequirementsFromText(rawText).map((item) =>
    withCorrectedUnit({
      description: item.description,
      brand: item.brand ?? null,
      quantity: item.quantity,
      unit: item.unit,
      category: item.category ?? null,
    })
  );

  const normalizedAi = aiItems
    .filter((item) => asString(item.description) || asString(item.brand))
    .map((item) => withCorrectedUnit(item));

  if (textItems.length >= 2) {
    return textItems;
  }

  if (normalizedAi.length >= 2) return normalizedAi;

  if (normalizedAi.length === 1) {
    const desc = normalizedAi[0].description || "";
    if (textItems.length === 1 && looksLikeMergedSummary(desc)) {
      return textItems;
    }
    if (looksLikeMergedSummary(desc) && textItems.length >= 1) {
      return textItems;
    }
  }

  if (normalizedAi.length === 1) return normalizedAi;
  if (textItems.length === 1) {
    return textItems;
  }

  return normalizedAi;
}

/**
 * After AI/heuristic parse, align items with deterministic text extraction:
 * strip quote-intros on every line and prefer composite text when it finds more rows.
 */
export function finalizeParsedItemsForRfq(
  parsedItems: LooseItem[],
  rawText: string
): LooseItem[] {
  const stripped = parsedItems
    .filter((item) => asString(item.description) || asString(item.brand))
    .map((item) =>
      withCorrectedUnit({
        ...item,
        description: stripQuoteIntroFromDescription(
          asString(item.description) || asString(item.brand) || ""
        ),
      })
    )
    .filter((item) => asString(item.description));

  const fromText = extractRequirementsFromText(rawText).map((item) =>
    withCorrectedUnit({
      description: item.description,
      brand: item.brand ?? null,
      quantity: item.quantity,
      unit: item.unit,
      category: item.category ?? null,
    })
  );

  if (fromText.length > stripped.length) return fromText;
  if (fromText.length >= 2 && fromText.length >= stripped.length) return fromText;

  const resolved = resolveParsedItems(stripped, rawText);
  if (fromText.length > resolved.length) return fromText;
  if (resolved.length > stripped.length) return resolved;
  return stripped.length > 0 ? stripped : resolved;
}

/** Stable hash of requirement line ids, text, qty, and unit — not RFQ row metadata. */
export function rfqRequirementsFingerprint(rfq: {
  parsedSpecs?: unknown;
  rawText?: string | null;
}): string {
  const items = extractRfqItems(rfq.parsedSpecs, rfq.rawText ?? "");
  const canonical = items
    .map((item) => ({
      lineNumber: item.lineNumber,
      description: item.description.trim(),
      quantity: item.quantity,
      unit: item.unit.trim(),
    }))
    .sort((a, b) => a.lineNumber - b.lineNumber);
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex").slice(0, 16);
}
