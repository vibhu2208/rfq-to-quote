import { intraStateGstFromTaxable, round2 } from "@/lib/accounting/money";

export const QUOTE_NAVY = "#1F3A5F";
export const QUOTE_GRAY = "#666666";
export const QUOTE_MUTED_BG = "#F3F5F7";
export const QUOTE_LINE = "#D0D5DB";

/** Colors taken from public/quotation.docx (rptQuotOrder). */
export const QUOTE_TEMPLATE_BLUE = "#0000FF";
export const QUOTE_TEMPLATE_HEADER = "#FFFF00";
export const QUOTE_TEMPLATE_BORDER = "#000000";
export const QUOTE_LETTERHEAD_SRC = "/quote-letterhead.jpeg";
export const QUOTE_STAMP_SRC = "/quote-stamp.jpeg";

export function formatQuoteAmount(n: number): string {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n || 0);
}

export type QuoteGstSplitLabel = "IGST" | "CGST_SGST" | "NONE";

/** Name the tax the quote actually computed (interstate IGST vs intra-state CGST+SGST). */
export function quoteGstSplitFromAmounts(input: {
  withGst: boolean;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
}): QuoteGstSplitLabel {
  if (!input.withGst) return "NONE";
  const igst = Number(input.igstAmount) || 0;
  const cgst = Number(input.cgstAmount) || 0;
  const sgst = Number(input.sgstAmount) || 0;
  if (igst > 0 && cgst <= 0 && sgst <= 0) return "IGST";
  if (cgst > 0 || sgst > 0) return "CGST_SGST";
  return "NONE";
}

function cgstSgstFromBucket(tax: number, rate: number): [number, number] {
  if (rate > 0) {
    const taxable = round2((tax * 100) / rate);
    const split = intraStateGstFromTaxable(taxable, rate);
    return [split.cgstAmount, split.sgstAmount];
  }
  const half = round2(tax / 2);
  return [half, half];
}

function halfRateLabel(rate: number): string {
  const half = rate / 2;
  return Number.isInteger(half) ? String(half) : String(half);
}

function pushGstBucket(
  parts: string[],
  rate: number,
  tax: number,
  split?: QuoteGstSplitLabel
) {
  if (split === "IGST") {
    parts.push(`IGST@${rate}% ${formatQuoteAmount(tax)}`);
    return;
  }
  if (split === "CGST_SGST") {
    const [cgst, sgst] = cgstSgstFromBucket(tax, rate);
    const half = halfRateLabel(rate);
    parts.push(`CGST@${half}% ${formatQuoteAmount(cgst)}`);
    parts.push(`SGST@${half}% ${formatQuoteAmount(sgst)}`);
    return;
  }
  parts.push(`GST@${rate}% ${formatQuoteAmount(tax)}`);
}

export function formatTaxAnalysis(input: {
  taxable: number;
  withGst: boolean;
  gstBuckets: Array<[number, number]>;
  gstAmount: number;
  discountAmount?: number;
  discountPercent?: number;
  deliveryCharge?: number;
  otherTaxAmount?: number;
  otherTaxLabel?: string;
  /** When set, tax lines say IGST or CGST+SGST instead of a generic GST. */
  gstSplit?: QuoteGstSplitLabel;
}): string {
  const parts = [`Tax Analysis: Taxable Amount: ${formatQuoteAmount(input.taxable)}`];
  if (input.withGst) {
    if (input.gstBuckets.length > 0) {
      for (const [rate, tax] of input.gstBuckets) {
        pushGstBucket(parts, rate, tax, input.gstSplit);
      }
    } else if (input.gstAmount > 0) {
      if (input.gstSplit === "IGST") {
        parts.push(`IGST ${formatQuoteAmount(input.gstAmount)}`);
      } else if (input.gstSplit === "CGST_SGST") {
        const rate =
          input.gstBuckets.length > 0 ? input.gstBuckets[0]![0] : 18;
        const [cgst, sgst] = cgstSgstFromBucket(input.gstAmount, rate);
        parts.push(`CGST ${formatQuoteAmount(cgst)}`);
        parts.push(`SGST ${formatQuoteAmount(sgst)}`);
      } else {
        parts.push(`GST ${formatQuoteAmount(input.gstAmount)}`);
      }
    }
  }
  if (input.discountAmount && input.discountAmount > 0) {
    const pct =
      input.discountPercent && input.discountPercent > 0
        ? ` (${Number(input.discountPercent)}%)`
        : "";
    parts.push(`Discount${pct}: -${formatQuoteAmount(input.discountAmount)}`);
  }
  if (input.deliveryCharge && input.deliveryCharge > 0) {
    parts.push(`Freight: ${formatQuoteAmount(input.deliveryCharge)}`);
  }
  if (input.otherTaxAmount && input.otherTaxAmount > 0) {
    parts.push(`${input.otherTaxLabel || "Other tax"}: ${formatQuoteAmount(input.otherTaxAmount)}`);
  }
  return parts.join("  ");
}

export function quoteIntro(companyName: string): string {
  const name = companyName.trim() || "us";
  return `At the outset we thank you for your interest in buying the products from ${name}. We are pleased to quote our best prices as:`;
}

export function defaultQuoteTerms(paymentTerms?: string): string {
  return `Payment Terms: ${paymentTerms?.trim() || "Against Delivery"}`;
}

export function quoteSignatoryName(signatory?: string): string {
  const name = signatory?.trim();
  if (!name || /^authorized signatory$/i.test(name)) return "Gopal Agrawal";
  return name;
}

/** Business calendar for quotations (India Standard Time). */
export const QUOTE_TIME_ZONE = "Asia/Kolkata";

type QuoteDatePattern = "yyyy-MM-dd" | "dd/MM/yyyy" | "dd MMM yyyy";

/**
 * Format a timestamp in IST so Preview/PDF/list dates don't shift on UTC servers.
 * Example: 2026-11-10T22:05:00Z (3:35 AM IST on 11 Nov) → 11/11/2026.
 */
export function formatQuoteInstant(
  date: Date | string | number | null | undefined,
  pattern: QuoteDatePattern = "dd/MM/yyyy",
  timeZone = QUOTE_TIME_ZONE
): string {
  if (date == null || date === "") return "";
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: pattern === "dd MMM yyyy" ? "short" : "2-digit",
    day: "2-digit",
  }).formatToParts(d);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value || "";

  const y = get("year");
  const m = get("month");
  const day = get("day");
  if (!y || !m || !day) return "";

  if (pattern === "yyyy-MM-dd") {
    return `${y}-${m}-${day.padStart(2, "0")}`;
  }
  if (pattern === "dd MMM yyyy") {
    return `${day} ${m} ${y}`;
  }
  return `${day}/${m}/${y}`;
}

/** Quote list / dashboard "Updated" — calendar date and clock time in IST. */
export function formatQuoteListUpdated(
  date: Date | string | number | null | undefined
): string {
  if (date == null || date === "") return "—";
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "—";
  const day = formatQuoteInstant(d, "dd MMM yyyy");
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: QUOTE_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return `${day}, ${time}`;
}

/** Today's quotation calendar date in IST as yyyy-MM-dd. */
export function todayQuoteDateIso(now: Date = new Date()): string {
  return formatQuoteInstant(now, "yyyy-MM-dd");
}

/** Display quotation date as dd/MM/yyyy from a yyyy-MM-dd value. */
export function formatQuoteDateDisplay(iso?: string | null): string {
  const datePart = (iso || todayQuoteDateIso()).slice(0, 10);
  const [y, m, d] = datePart.split("-");
  if (!y || !m || !d) return datePart;
  return `${d}/${m}/${y}`;
}

/** Match PDF header date: prefer explicit quote date; else issued/created instant in IST. */
export function resolveQuoteDocumentDisplayDate(input: {
  quoteDateYmd?: string | null;
  issuedAt?: string | Date | null;
  createdAt?: string | Date | null;
}): string {
  const ymd = input.quoteDateYmd?.trim().slice(0, 10);
  if (ymd && /^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return formatQuoteDateDisplay(ymd);
  }
  const anchor = input.issuedAt ?? input.createdAt;
  if (anchor) {
    return formatQuoteInstant(anchor, "dd/MM/yyyy");
  }
  return formatQuoteDateDisplay(todayQuoteDateIso());
}

/**
 * Persist a calendar quote date as noon IST (06:30 UTC).
 * Avoids host-local `T12:00:00` parsing that flips the day on UTC servers.
 */
export function parseQuoteDate(iso?: string | null): Date | null {
  const datePart = iso?.trim().slice(0, 10);
  if (!datePart || !/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;
  const d = new Date(`${datePart}T12:00:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Product details for a quote line, stripping a catalog "Name — details" prefix. */
export function quoteLineDetails(aliasName: string | null | undefined, description: string): string {
  const alias = aliasName?.trim() || "";
  const desc = description.trim();
  if (!desc) return "";
  if (alias && desc === alias) return "";
  if (alias && desc.startsWith(`${alias} — `)) return desc.slice(alias.length + 3);
  if (alias && desc.startsWith(`${alias} - `)) return desc.slice(alias.length + 3);
  return description;
}

export function formatQuoteHsn(hsn?: string | null): string {
  const value = hsn?.trim();
  return value ? value : "-";
}

export const DEFAULT_QUOTE_UNIT = "nos";

export const QUOTE_UNITS = [
  { value: "nos", label: "Nos" },
  { value: "pcs", label: "Pcs" },
  { value: "set", label: "Set" },
  { value: "box", label: "Box" },
  { value: "pkt", label: "Pkt" },
  { value: "bag", label: "Bag" },
  { value: "ctn", label: "Ctn" },
  { value: "doz", label: "Doz" },
  { value: "prs", label: "Pair" },
  { value: "rol", label: "Rol" },
  { value: "mtr", label: "Mtr" },
  { value: "sqm", label: "Sqm" },
  { value: "kgs", label: "Kgs" },
  { value: "ltr", label: "Ltr" },
  { value: "lot", label: "Lot" },
] as const;

export function normalizeQuoteUnit(unit?: string | null): string {
  const raw = (unit || DEFAULT_QUOTE_UNIT).trim();
  if (!raw) return DEFAULT_QUOTE_UNIT;
  const match = QUOTE_UNITS.find((u) => u.value.toLowerCase() === raw.toLowerCase());
  return match?.value || raw;
}

export function quoteUnitOptions(current?: string | null): Array<{ value: string; label: string }> {
  const value = normalizeQuoteUnit(current);
  if (QUOTE_UNITS.some((u) => u.value === value)) return [...QUOTE_UNITS];
  return [...QUOTE_UNITS, { value, label: value }];
}

/** Display unit on preview/PDF — preserves editor choice (Pcs stays PCS, not NOS). */
export function formatQuoteUnit(unit?: string | null): string {
  const raw = (unit || DEFAULT_QUOTE_UNIT).trim();
  if (!raw) return DEFAULT_QUOTE_UNIT.toUpperCase();
  if (/^(pc|pcs|piece|pieces)$/i.test(raw)) return "PCS";
  return normalizeQuoteUnit(raw).toUpperCase();
}

export function formatQuoteQty(
  qty: number,
  unit: string,
  showUnit?: boolean | null
): string {
  const q = Number.isInteger(qty) ? String(qty) : String(qty);
  if (!quoteShowUnit(showUnit)) return q;
  return `${q} ${formatQuoteUnit(unit)}`;
}

/** Customer-facing rate: list price, plus a line discount when one was applied. */
export function formatQuoteRateLabel(
  unitPrice: number,
  discountPercent?: number | null
): { amount: string; discountLabel: string | null } {
  const pct = Number(discountPercent);
  const hasDiscount = Number.isFinite(pct) && pct > 0;
  const shown = hasDiscount ? Math.min(100, Math.round(pct * 100) / 100) : 0;
  const pretty = Number.isInteger(shown) ? String(shown) : String(shown);
  return {
    amount: formatQuoteAmount(unitPrice || 0),
    discountLabel: hasDiscount ? `less ${pretty}%` : null,
  };
}

/**
 * Buyer meta line on the quotation. Blank phone and GSTIN are omitted so the
 * document does not print dangling "M: ." or "GSTIN:" labels.
 */
export function quoteBuyerContactParts(input: {
  state?: string | null;
  phone?: string | null;
  gstin?: string | null;
}): { lead: string; gstin: string } {
  const state = input.state?.trim() || "";
  const phone = input.phone?.trim() || "";
  const gstin = input.gstin?.trim() || "";
  return {
    lead: [state, phone ? `M: ${phone}` : ""].filter(Boolean).join("  "),
    gstin,
  };
}

export function quoteBuyerContactLine(input: {
  state?: string | null;
  phone?: string | null;
  gstin?: string | null;
}): string {
  const { lead, gstin } = quoteBuyerContactParts(input);
  return [lead, gstin ? `Buyer GSTIN: ${gstin}` : ""].filter(Boolean).join("  ");
}

export type QuoteSellerHeader = {
  name: string;
  address: string;
  gstin: string;
  logoSrc?: string;
};

/** Seller block at the top of quote preview/PDF (org company settings). */
export function quoteSellerHeader(company: {
  name?: string | null;
  address?: string | null;
  gstin?: string | null;
  logoUrl?: string | null;
}): QuoteSellerHeader {
  const logo = company.logoUrl?.trim();
  return {
    name: company.name?.trim() || "",
    address: (company.address || "").trim(),
    gstin: (company.gstin || "").trim(),
    logoSrc: logo || undefined,
  };
}

function contactPhoneDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/** Last 10 digits when long enough — matches duplicate landlines embedded in address text. */
function contactPhoneDedupeKey(numberPart: string): string | null {
  const digits = contactPhoneDigits(numberPart);
  if (digits.length >= 10) return digits.slice(-10);
  if (digits.length >= 6) return digits;
  return null;
}

const CONTACT_PHONE_TOKEN_RE =
  /(PH|Phone|Tel|Mobile|Mob)\s*:?\s*([+\d][\d\s\-()]{6,})/gi;

function contactPhoneTokenLabel(raw: string): "PH" | "Mobile" {
  return /^mob/i.test(raw) ? "Mobile" : "PH";
}

function contactSegmentDedupeKey(segment: string): string {
  const stripped = stripContactPhoneLabel(segment);
  const key = contactPhoneDedupeKey(stripped);
  if (key) return `tel:${key}`;
  const digits = contactPhoneDigits(stripped);
  if (digits.length >= 6) return `tel:${digits}`;
  return stripped.toLowerCase();
}

/**
 * Collapse duplicate phone tokens across `|`-joined footer segments.
 * Extracts phones from inside address text (e.g. pincode + PH on the same segment).
 */
export function collapseDuplicateContactPipeSegments(line: string): string {
  if (!line.trim()) return line;
  const segments = line.split(/\s*\|\s*/).map((part) => part.trim()).filter(Boolean);
  const seenPhones = new Set<string>();
  const textSegments: string[] = [];
  const phoneSegments: string[] = [];

  for (const segment of segments) {
    const re = new RegExp(CONTACT_PHONE_TOKEN_RE.source, "gi");
    const tokens: Array<{ label: "PH" | "Mobile"; value: string; span: string }> = [];
    for (const match of segment.matchAll(re)) {
      const label = contactPhoneTokenLabel(match[1] ?? "");
      const value = (match[2] ?? "").trim();
      if (!value) continue;
      tokens.push({ label, value, span: match[0] });
    }

    let remainder = segment;
    if (tokens.length > 0) {
      remainder = segment.replace(re, " ").replace(/\s{2,}/g, " ").trim();
    }

    for (const token of tokens) {
      const key = contactPhoneDedupeKey(token.value);
      if (!key || seenPhones.has(key)) continue;
      seenPhones.add(key);
      phoneSegments.push(`${token.label}: ${token.value}`);
    }

    if (remainder) {
      const compact = remainder.replace(/\s/g, "");
      const bareKey = contactPhoneDedupeKey(remainder);
      const barePhoneOnly =
        tokens.length === 0 && bareKey != null && /^[\d\-+()]+$/.test(compact);
      if (barePhoneOnly) {
        if (seenPhones.has(bareKey)) continue;
        seenPhones.add(bareKey);
        phoneSegments.push(`PH: ${remainder.trim()}`);
        continue;
      }
      textSegments.push(remainder);
    }
  }

  return [...textSegments, ...phoneSegments].join(" | ");
}

/** Dedupe `|`-joined footer contact segments (normalize digits; keep first occurrence). */
export function dedupePipeSeparatedContactLine(line: string | null): string | null {
  if (!line?.trim()) return null;
  const collapsed = collapseDuplicateContactPipeSegments(line);
  const segments = collapsed
    .split(/\s*\|\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const segment of segments) {
    const key = contactSegmentDedupeKey(segment);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(segment);
  }
  return unique.length > 0 ? unique.join(" | ") : null;
}

/** Strip duplicated contact labels so company.phone can be stored as `PH: …`. */
function stripContactPhoneLabel(value: string): string {
  return value.replace(/^(?:PH|Mobile)\s*:\s*/i, "").trim();
}

/** Split a stored phone/mobile field that already contains `|`-joined contact segments. */
function appendContactPhoneEntries(
  entries: Array<{ label: "PH" | "Mobile"; raw?: string | null }>,
  defaultLabel: "PH" | "Mobile",
  raw?: string | null
) {
  if (!raw?.trim()) return;
  const segments = raw
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean);
  if (segments.length <= 1) {
    entries.push({ label: defaultLabel, raw });
    return;
  }
  for (const segment of segments) {
    const ph = segment.match(/^PH:\s*(.+)$/i);
    const mobile = segment.match(/^Mobile:\s*(.+)$/i);
    if (ph?.[1]) entries.push({ label: "PH", raw: ph[1] });
    else if (mobile?.[1]) entries.push({ label: "Mobile", raw: mobile[1] });
    else entries.push({ label: defaultLabel, raw: segment });
  }
}

function dedupeContactPhones(
  entries: Array<{ label: "PH" | "Mobile"; raw?: string | null }>
): Array<{ label: "PH" | "Mobile"; value: string }> {
  const out: Array<{ label: "PH" | "Mobile"; value: string }> = [];
  const seen = new Set<string>();
  for (const { label, raw } of entries) {
    const value = stripContactPhoneLabel(raw?.trim() || "");
    if (!value) continue;
    const key = contactPhoneDedupeKey(value) || value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ label, value });
  }
  return out;
}

function peelAllPhFromAddress(raw: string): {
  remainder: string;
  phones: string[];
} {
  const peeled = peelEmbeddedContactPhones(raw);
  return { remainder: peeled.remainder, phones: peeled.phones };
}

function peelEmbeddedContactPhones(raw: string): {
  remainder: string;
  phones: string[];
  mobiles: string[];
} {
  const phones: string[] = [];
  const mobiles: string[] = [];
  const re = new RegExp(CONTACT_PHONE_TOKEN_RE.source, "gi");
  for (const match of raw.matchAll(re)) {
    const label = contactPhoneTokenLabel(match[1] ?? "");
    const value = (match[2] ?? "").trim();
    if (!value) continue;
    if (label === "Mobile") mobiles.push(value);
    else phones.push(value);
  }
  const remainder = raw
    .replace(re, " ")
    .replace(/\s*\|\s*\|\s*/g, " | ")
    .replace(/^\s*\|\s*|\s*\|\s*$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return { remainder, phones, mobiles };
}

export const DEFAULT_QUOTE_TAGLINE = "ENABLING IT   |   ISO 9001:2015";
export const DEFAULT_QUOTE_SERVICES =
  "Computer Hardware & Software, Electrical & Electronic Kits, Networking, Corporate Training. Customized Software Solutions, Mobile App Development, E-Commerce Solutions, Plagiarism Checker";

export type QuoteFooterLines = {
  line1: string | null;
  line2: string | null;
};

export function quoteBankDetailsLines(company: {
  bankName?: string;
  bankBranch?: string;
  bankIfsc?: string;
  bankAccount?: string;
  bankAccountType?: string;
}): QuoteFooterLines {
  const parts = [
    company.bankName,
    company.bankBranch ? `Branch: ${company.bankBranch}` : null,
    company.bankIfsc ? `IFSC Code: ${company.bankIfsc}` : null,
    company.bankAccount ? `A/C No: ${company.bankAccount}` : null,
    company.bankAccountType ? `A/C Type: ${company.bankAccountType}` : null,
  ].filter(Boolean);

  if (parts.length === 0) {
    return { line1: null, line2: null };
  }

  return {
    line1: `Bank Details: ${parts.join("  ")}`,
    line2: null,
  };
}

/** @deprecated Prefer quoteBankDetailsLines for two-line footer layout. */
export function quoteBankDetailsLine(company: {
  bankName?: string;
  bankBranch?: string;
  bankIfsc?: string;
  bankAccount?: string;
  bankAccountType?: string;
}): string | null {
  const { line1, line2 } = quoteBankDetailsLines(company);
  if (!line1 && !line2) return null;
  return [line1, line2].filter(Boolean).join("  ");
}

function peelContactField(
  raw: string,
  label: RegExp
): { remainder: string; value: string | null } {
  const match = raw.match(label);
  if (!match?.[1]) return { remainder: raw.trim(), value: null };
  const value = match[1].trim();
  const remainder = raw
    .replace(match[0], " ")
    .replace(/\s*\|\s*\|\s*/g, " | ")
    .replace(/^\s*\|\s*|\s*\|\s*$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return { remainder, value: value || null };
}

export function quoteContactFooterLines(company: {
  address?: string;
  phone?: string;
  mobile?: string;
  email?: string;
  website?: string;
}): QuoteFooterLines {
  let address = (company.address || "").trim();
  let email = (company.email || "").trim();
  let website = (company.website || "").trim();

  // If address was stored as one joined footer string, split digital bits out.
  const fromEmail = peelContactField(
    address,
    /(?:^|\|\s*)Email:\s*([^|]+)/i
  );
  address = fromEmail.remainder;
  if (!email && fromEmail.value) email = fromEmail.value;

  const fromWeb = peelContactField(
    address,
    /(?:^|\|\s*)Website:\s*([^|]+)/i
  );
  address = fromWeb.remainder;
  if (!website && fromWeb.value) website = fromWeb.value;

  const peeledContact = peelEmbeddedContactPhones(address);
  address = peeledContact.remainder;

  const mobilesFromAddress: string[] = [...peeledContact.mobiles];
  for (;;) {
    const peeledMobile = peelContactField(
      address,
      /(?:^|\|\s*)Mobile:\s*([^|]+)/i
    );
    if (!peeledMobile.value) break;
    mobilesFromAddress.push(peeledMobile.value);
    address = peeledMobile.remainder;
  }

  if (/^Address:\s*/i.test(address)) {
    address = address.replace(/^Address:\s*/i, "").trim();
  }

  const phoneEntries: Array<{ label: "PH" | "Mobile"; raw?: string | null }> =
    [];
  for (const peeled of peeledContact.phones) {
    phoneEntries.push({ label: "PH", raw: peeled });
  }
  for (const mobile of mobilesFromAddress) {
    phoneEntries.push({ label: "Mobile", raw: mobile });
  }
  appendContactPhoneEntries(phoneEntries, "PH", company.phone);
  const mobileRaw = company.mobile?.trim() || "";
  const phoneRaw = company.phone?.trim() || "";
  if (mobileRaw && mobileRaw !== phoneRaw) {
  const mobileDigits = contactPhoneDigits(stripContactPhoneLabel(mobileRaw));
  const alreadyInList = phoneEntries.some((entry) => {
    const digits = contactPhoneDigits(
      stripContactPhoneLabel(entry.raw?.trim() || "")
    );
    return digits.length >= 6 && digits === mobileDigits;
  });
  if (!alreadyInList) {
    appendContactPhoneEntries(phoneEntries, "Mobile", company.mobile);
  }
  }
  const phoneParts = dedupeContactPhones(phoneEntries).map(
    ({ label, value }) => `${label}: ${value}`
  );
  const primary = [
    address ? `Address: ${address}` : null,
    ...phoneParts,
  ].filter(Boolean);
  const digital = [
    email ? `Email: ${email}` : null,
    website ? `Website: ${website}` : null,
  ].filter(Boolean);

  return {
    line1: dedupePipeSeparatedContactLine(
      primary.length > 0 ? primary.join(" | ") : null
    ),
    line2: digital.length > 0 ? digital.join(" | ") : null,
  };
}

/**
 * Single canonical contact footer line for preview, PDF, and print paths.
 * Always applies pipe-segment deduplication.
 */
export function formatQuoteContactFooterLine1(company: {
  address?: string;
  phone?: string;
  mobile?: string;
  email?: string;
  website?: string;
}): string | null {
  const { line1 } = quoteContactFooterLines(company);
  if (!line1?.trim()) return null;
  return dedupePipeSeparatedContactLine(line1) ?? line1;
}

/** @deprecated Prefer quoteContactFooterLines for two-line footer layout. */
export function quoteContactFooterLine(company: {
  address?: string;
  phone?: string;
  mobile?: string;
  email?: string;
  website?: string;
}): string {
  const { line1, line2 } = quoteContactFooterLines(company);
  return [line1, line2].filter(Boolean).join(" | ");
}

export function quoteShowHsn(showHsn?: boolean | null): boolean {
  return showHsn !== false;
}

export function quoteShowUnit(showUnit?: boolean | null): boolean {
  return showUnit !== false;
}

/** SN + description + qty + rate + amount, plus optional HSN and GST/tax. */
export function quoteTableColCount(withGst: boolean, showHsn: boolean): number {
  return 5 + (showHsn ? 1 : 0) + (withGst ? 2 : 0);
}

export function quoteWordsColSpan(withGst: boolean, showHsn: boolean): number {
  return 3 + (showHsn ? 1 : 0) + (withGst ? 1 : 0);
}

export const QUOTE_CLOSING =
  "We look forward to your favorable response to our proposal. We trust that you will find our offer competitive and would be pleased to receive your valued order. Should you require any further information or clarification, please feel free to contact us. We are committed to delivering the best products and services to your organization and assure you of our highest level of service at all times.";
