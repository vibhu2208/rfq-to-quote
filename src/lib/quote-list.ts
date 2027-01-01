import type { Prisma, QuoteSource, QuoteStatus } from "@prisma/client";
import {
  calendarDateQueryParamNeedsNormalize,
  parseCalendarDateQueryParam,
} from "@/lib/calendar-date-param";
import { todayQuoteDateIso } from "@/lib/quote-format";
import { clampOneBasedListPage } from "@/lib/products-list-url";
import { formatLedgerStatusLabel } from "@/lib/ledger-status-label";
import { QUOTE_SOURCE_LABELS } from "@/lib/quote-source";

/** Small enough that a few dozen quotes paginate instead of rendering the full set. */
export const QUOTE_LIST_PAGE_SIZE = 25;

/** CSV export cap. The file says so when the match set is larger. */
export const QUOTE_LIST_EXPORT_LIMIT = 5000;

export const QUOTE_LIST_SORTS = ["updated", "number", "buyer", "status", "total"] as const;

export type QuoteListSort = (typeof QUOTE_LIST_SORTS)[number];

export const QUOTE_LIST_STATUSES = [
  "DRAFT",
  "SENT",
  "VIEWED",
  "UNDER_NEGOTIATION",
  "REVISED",
  "ACCEPTED",
  "REJECTED",
  "INVOICE_GENERATED",
  "PAYMENT_PENDING",
  "PAYMENT_RECEIVED",
  "DELIVERED",
  "CLOSED",
] as const;

/** Status choices shown in the quotes table Status column filter. */
export const QUOTE_LIST_COLUMN_STATUSES = QUOTE_LIST_STATUSES.map((value) => ({
  value,
  label: formatLedgerStatusLabel(value),
}));

export const QUOTE_LIST_SOURCES = Object.keys(
  QUOTE_SOURCE_LABELS
) as QuoteSource[];

/** Quotes that count toward dashboard pipeline value. */
export const PIPELINE_QUOTE_STATUSES = [
  "SENT",
  "VIEWED",
  "UNDER_NEGOTIATION",
  "REVISED",
] as const satisfies readonly QuoteStatus[];

/** Quotes that count as won on the dashboard. */
export const WON_QUOTE_STATUSES = [
  "ACCEPTED",
  "INVOICE_GENERATED",
  "PAYMENT_PENDING",
  "PAYMENT_RECEIVED",
  "DELIVERED",
  "CLOSED",
] as const satisfies readonly QuoteStatus[];

export type QuoteListFilters = {
  q: string;
  client: string;
  product: string;
  from: string;
  to: string;
  status: string;
  gst: string;
  assist: string;
  min: string;
  max: string;
  sort: string;
  dir: "asc" | "desc";
  /** Inclusive lower bound on quote.updatedAt (YYYY-MM-DD). */
  updatedFrom: string;
  /** Comma-separated quote sources selected in the Source column filter. */
  source: string;
  /** Inclusive IST datetime lower bound for createdAt (`YYYY-MM-DDTHH:mm`). */
  created: string;
  /** Inclusive IST datetime lower bound for updatedAt (`YYYY-MM-DDTHH:mm`). */
  updatedAt: string;
  /** Owner user id, or `unassigned` for quotes with no owner. */
  owner: string;
  page: number;
};

function one(v: string | string[] | undefined): string {
  if (Array.isArray(v)) return (v[0] || "").trim();
  return (v || "").trim();
}

/** Parse `min` / `max` list params as finite amounts ≥ 0; invalid tokens become "". */
export function parseQuoteListMoneyParam(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) return "";
  return trimmed;
}

/** True when the URL still carries an invalid or non-canonical money query value. */
export function quoteListMoneyParamNeedsNormalize(
  raw: string | null | undefined,
  parsed: string
): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return false;
  return parsed !== trimmed;
}

/** Drop unknown status tokens from comma-separated list filters. */
/** True when the URL still carries unknown or invalid status tokens. */
export function quoteListStatusParamNeedsNormalize(
  raw: string | null | undefined
): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return false;
  return normalizeQuoteListStatusParam(trimmed) !== trimmed;
}

export function normalizeQuoteListStatusParam(raw: string): string {
  const parts = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const valid = parts.filter((s): s is QuoteStatus =>
    (QUOTE_LIST_STATUSES as readonly string[]).includes(s)
  );
  return valid.join(",");
}

const QUOTE_LIST_DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** Parse `YYYY-MM-DDTHH:mm` as an IST wall time; invalid tokens become "". */
export function parseQuoteListDateTimeParam(
  raw: string | null | undefined
): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  const match = QUOTE_LIST_DATETIME_RE.exec(trimmed);
  if (!match) return "";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (hour > 23 || minute > 59) return "";
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return "";
  }
  return trimmed;
}

/** Convert an IST `YYYY-MM-DDTHH:mm` value to a UTC Date. */
export function quoteListIstDateTime(value: string): Date | null {
  const parsed = parseQuoteListDateTimeParam(value);
  if (!parsed) return null;
  const instant = new Date(`${parsed}:00+05:30`);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

export function quoteListDateTimeParamNeedsNormalize(
  raw: string | null | undefined,
  parsed: string
): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return false;
  return parsed !== trimmed;
}

export function normalizeQuoteListSourceParam(raw: string): string {
  const seen = new Set<string>();
  const valid: QuoteSource[] = [];
  for (const part of raw.split(",").map((s) => s.trim()).filter(Boolean)) {
    if (!(part in QUOTE_SOURCE_LABELS) || seen.has(part)) continue;
    seen.add(part);
    valid.push(part as QuoteSource);
  }
  return valid.join(",");
}

export function quoteListSourceParamNeedsNormalize(
  raw: string | null | undefined
): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return false;
  return normalizeQuoteListSourceParam(trimmed) !== trimmed;
}

export function clampQuoteListPage(
  page: number,
  total: number,
  pageSize: number = QUOTE_LIST_PAGE_SIZE
): number {
  return clampOneBasedListPage(page, total, pageSize);
}

export function parseQuoteListFilters(
  sp: Record<string, string | string[] | undefined>
): QuoteListFilters {
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const sortRaw = one(sp.sort);
  const sort = (QUOTE_LIST_SORTS as readonly string[]).includes(sortRaw) ? sortRaw : "";
  return {
    q: one(sp.q),
    client: one(sp.client),
    product: one(sp.product),
    from: parseCalendarDateQueryParam(one(sp.from)),
    to: parseCalendarDateQueryParam(one(sp.to)),
    status: normalizeQuoteListStatusParam(one(sp.status)),
    gst: one(sp.gst),
    assist: one(sp.assist),
    min: parseQuoteListMoneyParam(one(sp.min)),
    max: parseQuoteListMoneyParam(one(sp.max)),
    sort,
    dir: one(sp.dir) === "asc" ? "asc" : "desc",
    updatedFrom: parseCalendarDateQueryParam(one(sp.updatedFrom)),
    source: normalizeQuoteListSourceParam(one(sp.source)),
    created: parseQuoteListDateTimeParam(one(sp.created)),
    updatedAt: parseQuoteListDateTimeParam(one(sp.updatedAt)),
    owner: one(sp.owner),
    page,
  };
}

/** Whether a debounced list filter should adopt the URL value (ignore stale router echoes). */
export function shouldSyncDebouncedQuoteFilterFromUrl(opts: {
  urlValue: string;
  localValue: string;
  lastPushedValue: string;
  isFocused: boolean;
  debouncePending: boolean;
  /** True while router has not yet caught up to our latest debounced push for this field. */
  awaitingUrlCatchUp: boolean;
}): boolean {
  if (opts.isFocused || opts.debouncePending) return false;
  if (opts.urlValue === opts.localValue) return false;
  // Late echo of a previous push after the user changed local before debounce caught up.
  if (opts.urlValue === opts.lastPushedValue && opts.localValue !== opts.lastPushedValue) {
    return false;
  }
  if (opts.localValue === opts.lastPushedValue && opts.urlValue !== opts.lastPushedValue) {
    return !opts.awaitingUrlCatchUp;
  }
  return true;
}

export const QUOTE_LIST_DATE_PRESETS = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "last7", label: "7 days" },
  { value: "last30", label: "30 days" },
  { value: "last4months", label: "4 months" },
  { value: "custom", label: "Custom range" },
] as const;

export type QuoteListDatePreset = (typeof QUOTE_LIST_DATE_PRESETS)[number]["value"];

function shiftIsoDate(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const shifted = new Date(Date.UTC(year!, month! - 1, day! + days));
  return shifted.toISOString().slice(0, 10);
}

function shiftIsoMonths(iso: string, months: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(year!, month! - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)
  ).getUTCDate();
  const clamped = Math.min(day!, lastDay);
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}-${String(clamped).padStart(2, "0")}`;
}

/** Inclusive IST calendar range for a quotes date preset. All time returns empty bounds. */
export function quoteListDateRangeForPreset(
  preset: Exclude<QuoteListDatePreset, "custom">,
  now: Date = new Date()
): { from: string; to: string } {
  const today = todayQuoteDateIso(now);
  if (preset === "all") return { from: "", to: "" };
  if (preset === "today") return { from: today, to: today };
  if (preset === "last7") return { from: shiftIsoDate(today, -6), to: today };
  if (preset === "last30") return { from: shiftIsoDate(today, -29), to: today };
  return { from: shiftIsoMonths(today, -4), to: today };
}

/** Toolbar date chips: honor `updatedFrom` when from/to are unset (dashboard deep links). */
export function quoteListDateToolbarRange(
  f: Pick<QuoteListFilters, "from" | "to" | "updatedFrom">
): { from: string; to: string } {
  if (f.from || f.to) return { from: f.from, to: f.to };
  if (f.updatedFrom) return { from: f.updatedFrom, to: "" };
  return { from: "", to: "" };
}

export function quoteListStatusFilterIncludes(
  value: string,
  statusValue: string
): boolean {
  if (!value.trim() || !statusValue) return false;
  const set = new Set(
    value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
  return set.has(statusValue);
}

export function quoteListDatePresetFromRange(
  from: string,
  to: string,
  now: Date = new Date()
): QuoteListDatePreset {
  if (!from && !to) return "all";
  for (const preset of ["today", "last7", "last30", "last4months"] as const) {
    const range = quoteListDateRangeForPreset(preset, now);
    if (range.from === from && range.to === to) return preset;
  }
  return "custom";
}

export function quoteListHasFilters(f: QuoteListFilters): boolean {
  return Boolean(
    f.q ||
      f.client ||
      f.product ||
      f.from ||
      f.to ||
      f.status ||
      f.gst ||
      f.assist ||
      f.min ||
      f.max ||
      f.updatedFrom ||
      f.source ||
      f.created ||
      f.updatedAt ||
      f.owner
  );
}

/** Quotes list title chip — “14 of 266 quotes” when filters narrow the set. */
export function quoteListHeaderCountLabel(
  hasFilters: boolean,
  filteredCount: number,
  scopeTotal: number
): string {
  if (hasFilters && scopeTotal > 0 && filteredCount !== scopeTotal) {
    return `${filteredCount} of ${scopeTotal} quotes`;
  }
  return `${scopeTotal} quotes`;
}

/** Footer label for the list value aggregate (sort/page are not filters). */
export function quoteListFooterAggregateLabel(hasFilters: boolean): string {
  return hasFilters ? "Filtered value" : "Total value";
}

export function quoteListQuery(f: Partial<QuoteListFilters>, page?: number): string {
  const params = new URLSearchParams();
  const set = (k: string, v?: string | number) => {
    const s = String(v ?? "").trim();
    if (s) params.set(k, s);
  };
  set("q", f.q);
  set("client", f.client);
  set("product", f.product);
  set("from", f.from);
  set("to", f.to);
  set("status", f.status);
  set("gst", f.gst);
  set("assist", f.assist);
  set("min", f.min);
  set("max", f.max);
  set("sort", f.sort);
  if (f.sort) set("dir", f.dir);
  set("updatedFrom", f.updatedFrom);
  set("source", f.source);
  set("created", f.created);
  set("updatedAt", f.updatedAt);
  set("owner", f.owner);
  const p = page ?? f.page ?? 1;
  if (p > 1) params.set("page", String(p));
  const qs = params.toString();
  return qs ? `/quotes?${qs}` : "/quotes";
}

function moneyBound(raw: string): number | null {
  if (!raw.trim()) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

function withStableId(
  order: Prisma.QuoteOrderByWithRelationInput[]
): Prisma.QuoteOrderByWithRelationInput[] {
  return [...order, { id: "asc" }];
}

export function quoteListOrderBy(
  f: Pick<QuoteListFilters, "sort" | "dir">
): Prisma.QuoteOrderByWithRelationInput[] {
  const dir = f.dir === "asc" ? "asc" : "desc";
  switch (f.sort) {
    case "number":
      // Legacy quoteNumber strings (e.g. Q/26-27/151) do not sort numerically — use createdAt.
      return withStableId([{ createdAt: dir }]);
    case "buyer":
      return withStableId([{ buyerCompany: dir }, { buyerName: dir }]);
    case "status":
      return withStableId([{ status: dir }, { updatedAt: "desc" }]);
    case "total":
      return withStableId([{ grandTotal: dir }, { updatedAt: "desc" }]);
    case "updated":
      // Same field as the list "Updated" column (`formatQuoteListUpdated(updatedAt)`).
      return withStableId([{ updatedAt: dir }]);
    default:
      return withStableId([{ updatedAt: "desc" }]);
  }
}

/** Next sort/direction when a column header is activated (toggle when already active). */
export function quoteListNextSort(
  f: Pick<QuoteListFilters, "sort" | "dir">,
  column: QuoteListSort
): { sort: QuoteListSort; dir: "asc" | "desc" } {
  const active = f.sort === column;
  const implicitUpdatedDesc = !f.sort && column === "updated";
  const dir: "asc" | "desc" = !active
    ? column === "buyer" || column === "number" || column === "status"
      ? "asc"
      : "desc"
    : implicitUpdatedDesc || f.dir === "asc"
      ? "desc"
      : "asc";
  return { sort: column, dir };
}

/** Next sort link for a column header. Text columns start ascending; amounts and dates start descending. */
export function quoteListSortQuery(
  f: QuoteListFilters,
  column: QuoteListSort
): string {
  const { sort, dir } = quoteListNextSort(f, column);
  return quoteListQuery({ ...f, sort, dir, page: 1 });
}

export type QuoteListRowSortable = {
  id: string;
  quoteNumber: string;
  buyerCompany: string;
  buyerName: string;
  status: string;
  updatedAt: string;
  grandTotal: number;
  /** Matches server “number” sort (`orderBy: createdAt`). */
  createdAt?: string;
};

function compareQuoteListRows(
  a: QuoteListRowSortable,
  b: QuoteListRowSortable,
  sort: QuoteListSort,
  dir: "asc" | "desc"
): number {
  const sign = dir === "asc" ? 1 : -1;
  let cmp = 0;

  switch (sort) {
    case "number": {
      const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
      const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
      cmp = ta - tb;
      if (cmp === 0) cmp = a.quoteNumber.localeCompare(b.quoteNumber, undefined, { numeric: true });
      break;
    }
    case "buyer": {
      const left = (a.buyerCompany || a.buyerName || "").toLocaleLowerCase();
      const right = (b.buyerCompany || b.buyerName || "").toLocaleLowerCase();
      cmp = left.localeCompare(right);
      break;
    }
    case "status":
      cmp = a.status.localeCompare(b.status);
      if (cmp === 0) cmp = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      break;
    case "total":
      cmp = a.grandTotal - b.grandTotal;
      if (cmp === 0) cmp = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      break;
    case "updated":
      cmp = Date.parse(a.updatedAt) - Date.parse(b.updatedAt);
      break;
    default:
      cmp = Date.parse(a.updatedAt) - Date.parse(b.updatedAt);
      break;
  }

  if (cmp === 0) cmp = a.id.localeCompare(b.id);
  return cmp * sign;
}

/** Client reorder is valid only when every matching row is already on the client (one page). */
export function quoteListShouldClientSort(total: number, loadedCount: number): boolean {
  return total > 0 && total <= loadedCount;
}

export function replaceQuoteListUrl(href: string): void {
  if (typeof window === "undefined") return;
  window.history.replaceState(window.history.state, "", href);
}

/** Stable cache key for list count/value — filters only, not sort or page. */
export function quoteListFilterStatsKey(f: QuoteListFilters): string {
  const { sort, dir, page, ...rest } = f;
  void sort;
  void dir;
  void page;
  return JSON.stringify(rest);
}

/** Client-side sort for the current page rows (optimistic UI before the server list returns). */
export function sortQuoteListRows<T extends QuoteListRowSortable>(
  rows: T[],
  f: Pick<QuoteListFilters, "sort" | "dir">
): T[] {
  const sort = (f.sort || "updated") as QuoteListSort;
  const dir = f.sort ? f.dir : "desc";
  return [...rows].sort((a, b) => compareQuoteListRows(a, b, sort, dir));
}

export function quoteListExportHref(f: Partial<QuoteListFilters>): string {
  const path = quoteListQuery({ ...f, page: 1 });
  const qs = path.startsWith("/quotes?") ? path.slice("/quotes".length) : "";
  return `/api/quotes/export${qs}`;
}

function csvCell(value: unknown, neutralize = false): string {
  let s = value == null ? "" : String(value);
  if (neutralize && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export type QuoteListCsvRow = {
  quoteNumber: string;
  quoteName: string;
  buyer: string;
  status: string;
  updated: string;
  grandTotal: number;
  withGst: boolean;
};

export function quoteListCsv(rows: QuoteListCsvRow[]): string {
  const header = ["Quote", "Name", "Buyer", "Status", "Updated", "Total", "GST"];
  const lines = [
    header.join(","),
    ...rows.map((row) =>
      [
        csvCell(row.quoteNumber, true),
        csvCell(row.quoteName, true),
        csvCell(row.buyer, true),
        csvCell(row.status, true),
        csvCell(row.updated, true),
        csvCell(row.grandTotal),
        csvCell(row.withGst ? "Yes" : "No", true),
      ].join(",")
    ),
  ];
  return lines.join("\n");
}

function dayStart(iso: string): Date | null {
  const parsed = parseCalendarDateQueryParam(iso);
  if (!parsed) return null;
  const d = new Date(`${parsed}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function dayEnd(iso: string): Date | null {
  const parsed = parseCalendarDateQueryParam(iso);
  if (!parsed) return null;
  const d = new Date(`${parsed}T23:59:59.999`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export { calendarDateQueryParamNeedsNormalize };

/** User-facing message when min/max or issued-date range is inverted. */
export function quoteListInvertedFilterMessage(
  f: Pick<QuoteListFilters, "min" | "max" | "from" | "to">
): string | null {
  const min = moneyBound(f.min);
  const max = moneyBound(f.max);
  if (min != null && max != null && min > max) {
    return "Min ₹ is greater than Max ₹ — adjust the range or clear filters";
  }
  if (f.from && f.to && f.from > f.to) {
    return "Start date is after end date — adjust the date range or clear filters";
  }
  return null;
}

export function quoteListWhere(f: QuoteListFilters): Prisma.QuoteWhereInput {
  const and: Prisma.QuoteWhereInput[] = [];

  if (f.q) {
    and.push({
      OR: [
        { quoteNumber: { contains: f.q, mode: "insensitive" } },
        { quoteName: { contains: f.q, mode: "insensitive" } },
        { buyerName: { contains: f.q, mode: "insensitive" } },
        { buyerCompany: { contains: f.q, mode: "insensitive" } },
        { buyerEmail: { contains: f.q, mode: "insensitive" } },
        { buyerPhone: { contains: f.q, mode: "insensitive" } },
        { buyerGstin: { contains: f.q, mode: "insensitive" } },
        {
          lineItems: {
            some: {
              OR: [
                { description: { contains: f.q, mode: "insensitive" } },
                { aliasName: { contains: f.q, mode: "insensitive" } },
                { product: { is: { name: { contains: f.q, mode: "insensitive" } } } },
                { product: { is: { code: { contains: f.q, mode: "insensitive" } } } },
              ],
            },
          },
        },
      ],
    });
  }

  if (f.client) {
    and.push({
      OR: [
        { buyerCompany: { contains: f.client, mode: "insensitive" } },
        { buyerName: { contains: f.client, mode: "insensitive" } },
        { buyerGstin: { contains: f.client, mode: "insensitive" } },
      ],
    });
  }

  if (f.product) {
    and.push({
      lineItems: {
        some: {
          OR: [
            { description: { contains: f.product, mode: "insensitive" } },
            { aliasName: { contains: f.product, mode: "insensitive" } },
            { product: { is: { name: { contains: f.product, mode: "insensitive" } } } },
            { product: { is: { code: { contains: f.product, mode: "insensitive" } } } },
          ],
        },
      },
    });
  }

  const from = f.from ? dayStart(f.from) : null;
  const to = f.to ? dayEnd(f.to) : null;
  if (from || to) {
    const range: Prisma.DateTimeFilter = {};
    if (from) range.gte = from;
    if (to) range.lte = to;
    and.push({ updatedAt: range });
  }

  const statuses = f.status
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is QuoteStatus =>
      (QUOTE_LIST_STATUSES as readonly string[]).includes(s)
    );
  if (statuses.length === 1) and.push({ status: statuses[0] });
  else if (statuses.length > 1) and.push({ status: { in: statuses } });

  const updatedFrom = f.updatedFrom ? dayStart(f.updatedFrom) : null;
  if (updatedFrom) and.push({ updatedAt: { gte: updatedFrom } });

  const sources = f.source
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is QuoteSource => s in QUOTE_SOURCE_LABELS);
  if (sources.length === 1) and.push({ source: sources[0] });
  else if (sources.length > 1) and.push({ source: { in: sources } });

  const createdFrom = f.created ? quoteListIstDateTime(f.created) : null;
  if (createdFrom) and.push({ createdAt: { gte: createdFrom } });

  const updatedAtFrom = f.updatedAt ? quoteListIstDateTime(f.updatedAt) : null;
  if (updatedAtFrom) {
    and.push({ updatedAt: { gte: updatedAtFrom } });
  }

  if (f.gst === "yes") and.push({ withGst: true });
  if (f.gst === "no") and.push({ withGst: false });
  if (f.assist === "1") and.push({ needsAssistance: true });
  if (f.owner === "unassigned") and.push({ ownerUserId: null });
  else if (f.owner) and.push({ ownerUserId: f.owner });

  const min = moneyBound(f.min);
  const max = moneyBound(f.max);
  if (min != null || max != null) {
    const range: Prisma.DecimalFilter = {};
    if (min != null) range.gte = min;
    if (max != null) range.lte = max;
    and.push({ grandTotal: range });
  }

  return and.length > 0 ? { AND: and } : {};
}
