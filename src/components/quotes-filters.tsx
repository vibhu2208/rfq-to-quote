"use client";

import {
  startTransition,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  FileText,
  Plus,
  Search,
  Sparkles,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  parseQuoteListFilters,
  QUOTE_LIST_DATE_PRESETS,
  quoteListDatePresetFromRange,
  quoteListDateRangeForPreset,
  quoteListDateToolbarRange,
  quoteListHasFilters,
  quoteListHeaderCountLabel,
  quoteListQuery,
  type QuoteListDatePreset,
  type QuoteListFilters,
} from "@/lib/quote-list";
import { useCrmPermissions } from "@/lib/access/client";
import {
  QUOTE_TEXT_FILTER_DEBOUNCE_MS,
  quoteListHrefForTextFilters,
  resolveQuoteListUrlEcho,
  type PendingQuoteListNav,
} from "@/lib/quote-list-debounced-nav";
import { stabilizeIntakeFile } from "@/lib/intake-file";
import { apiFetch, parseApiJson, userFacingFetchError } from "@/lib/fetch-error";
import {
  downloadQuoteSampleCsv,
  quoteCsvColumnSpecLines,
} from "@/lib/quotes/quote-csv-sample";
import { QuotesDateRangePanel } from "@/components/quotes-date-range-panel";

const fieldClass =
  "h-9 shrink-0 rounded-full border-0 bg-dark-secondary/[0.05] px-3 text-[13px] text-dark-primary outline-none placeholder:text-mid-green/65 focus:bg-white focus:ring-1 focus:ring-mid-green/30";

const SPREADSHEET_ACCEPT =
  ".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const MENU_WIDTH = 272;
const menuItemClass =
  "flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-light-green/15";

function MenuItemContent({
  icon: Icon,
  label,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  hint: string;
}) {
  return (
    <>
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-mid-green" strokeWidth={1.5} />
      <span>
        <span className="block text-sm text-dark-primary">{label}</span>
        <span className="block text-xs text-mid-green">{hint}</span>
      </span>
    </>
  );
}

function QuotesNewButton() {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [menuRect, setMenuRect] = useState<{ top: number; left: number } | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [menuOpen]);

  function toggleMenu() {
    const box = rootRef.current?.getBoundingClientRect();
    if (box) setMenuRect({ top: box.bottom + 6, left: box.right - MENU_WIDTH });
    setMenuOpen((v) => !v);
  }

  async function importFile(file: File) {
    setError("");
    setUploading(true);
    try {
      const upload = await stabilizeIntakeFile(file);
      const body = new FormData();
      body.append("file", upload);
      const res = await apiFetch("/api/quotes/from-spreadsheet", { method: "POST", body });
      const data = await parseApiJson<{ id?: string; error?: string }>(
        res,
        "Could not import that spreadsheet"
      );
      if (!res.ok || !data.id) {
        setError(
          typeof data.error === "string" ? data.error : "Could not import that spreadsheet"
        );
        return;
      }
      setPickerOpen(false);
      router.push(`/quotes/${data.id}`);
    } catch (err) {
      setError(userFacingFetchError(err, "Could not import that spreadsheet"));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const menu =
    mounted && menuOpen && menuRect
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ position: "fixed", top: menuRect.top, left: menuRect.left, width: MENU_WIDTH }}
            className="z-[80] overflow-hidden rounded-xl border border-light-green/40 bg-background py-1 shadow-xl"
          >
            <Link
              href="/quotes/new"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className={menuItemClass}
            >
              <MenuItemContent
                icon={FileText}
                label="Blank quote"
                hint="Start a quote from scratch"
              />
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                setError("");
                setPickerOpen(true);
              }}
              className={menuItemClass}
            >
              <MenuItemContent
                icon={Upload}
                label="Import CSV / Excel"
                hint="Upload line items from a spreadsheet"
              />
            </button>
            <Link
              href="/quotes/generate"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className={menuItemClass}
            >
              <MenuItemContent
                icon={Sparkles}
                label="Generate"
                hint="AI-assisted quote generation"
              />
            </Link>
          </div>,
          document.body
        )
      : null;

  const picker =
    mounted && pickerOpen
      ? createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-dark-primary/40 px-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-quote-title"
            onClick={() => {
              if (!uploading) setPickerOpen(false);
            }}
          >
            <div
              className="w-full max-w-md rounded-xl bg-background p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="import-quote-title" className="text-lg font-semibold">
                    Import CSV / Excel
                  </h2>
                  <p className="mt-1 text-sm text-mid-green">
                    Choose a spreadsheet with item, description, qty, unit, rate, and GST.
                  </p>
                  <ul className="mt-2 list-inside list-disc text-xs text-mid-green">
                    {quoteCsvColumnSpecLines().map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className="mt-2 text-xs font-medium text-dark-primary underline hover:text-mid-green"
                    onClick={() => downloadQuoteSampleCsv()}
                  >
                    Download sample CSV
                  </button>
                </div>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setPickerOpen(false)}
                  className="rounded-lg p-1.5 text-mid-green hover:bg-light-green/20"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) void importFile(dropped);
                }}
                className={`mt-4 flex min-h-[8.5rem] cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-5 text-center transition ${
                  dragOver
                    ? "border-mid-green bg-light-green/20"
                    : "border-light-green/40 bg-[#fbfaf6] hover:border-mid-green/70"
                }`}
              >
                <Upload className="h-5 w-5 text-mid-green" strokeWidth={1.5} />
                <span className="text-sm text-dark-primary">
                  {uploading ? "Importing…" : "Drop a CSV or Excel file here"}
                </span>
                <span className="inline-flex h-9 items-center rounded-full bg-mid-green px-3.5 text-sm font-medium text-background">
                  Choose file
                </span>
                <input
                  ref={fileRef}
                  type="file"
                  accept={SPREADSHEET_ACCEPT}
                  className="sr-only"
                  disabled={uploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void importFile(file);
                  }}
                />
              </label>

              {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={uploading}
        onClick={toggleMenu}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-mid-green px-3.5 text-sm font-medium text-background hover:bg-dark-secondary disabled:opacity-60"
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
        {uploading ? "Importing…" : "New"}
        <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} />
      </button>
      {menu}
      {picker}
    </div>
  );
}

export function QuotesFilters({
  filters,
  total,
  scopeTotal,
  needsHelpCount,
  onListNavigate,
}: {
  filters: QuoteListFilters;
  total: number;
  scopeTotal: number;
  needsHelpCount: number;
  onListNavigate?: (href: string, nextFilters: QuoteListFilters) => void;
}) {
  const router = useRouter();
  const perms = useCrmPermissions();
  const [ownerUsers, setOwnerUsers] = useState<
    Array<{ id: string; name: string; email: string }>
  >([]);
  useEffect(() => {
    if (!perms.canViewAllQuotes) return;
    const ac = new AbortController();
    void fetch("/api/leads/users", { signal: ac.signal })
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((data) => {
        if (!ac.signal.aborted) setOwnerUsers(data.items || []);
      })
      .catch(() => {
        if (!ac.signal.aborted) setOwnerUsers([]);
      });
    return () => ac.abort();
  }, [perms.canViewAllQuotes]);
  const [q, setQ] = useState(filters.q);
  const [dates, setDates] = useState(() => quoteListDateToolbarRange(filters));
  const [customOpen, setCustomOpen] = useState(false);
  const filtered = quoteListHasFilters({
    ...filters,
    q,
    from: dates.from,
    to: dates.to,
  });

  const snapshotRef = useRef({ filters, dates, q });
  const filtersRef = useRef(filters);
  const qInputRef = useRef<HTMLInputElement>(null);
  const customRangeRef = useRef<HTMLDivElement>(null);
  const customPanelRef = useRef<HTMLDivElement>(null);
  const [customPanelPos, setCustomPanelPos] = useState({
    top: 0,
    left: 0,
    ready: false,
  });
  const textRef = useRef({ q, client: filters.client, min: filters.min, max: filters.max });
  const navGenerationRef = useRef(0);
  const pendingNavRef = useRef<PendingQuoteListNav | null>(null);
  const debounceTimerRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    filtersRef.current = filters;
    textRef.current = { q, client: filters.client, min: filters.min, max: filters.max };
    // Props can lag `router.replace`; keep navigate()'s snapshot until the URL echo acks.
    if (pendingNavRef.current === null) {
      snapshotRef.current = { filters, dates, q };
    }
  });

  useEffect(() => {
    setDates(quoteListDateToolbarRange(filters));
  }, [filters.from, filters.to, filters.updatedFrom]);

  function clearTextFilterDebounce() {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }

  function pushListHref(href: string, merged: QuoteListFilters) {
    pendingNavRef.current = {
      generation: navGenerationRef.current,
      href,
    };
    if (onListNavigate) {
      onListNavigate(href, merged);
      return;
    }
    startTransition(() => {
      router.replace(href);
    });
  }

  function commitTextFiltersToUrl() {
    const href = quoteListHrefForTextFilters(
      snapshotRef.current.filters,
      textRef.current
    );
    const merged: QuoteListFilters = {
      ...snapshotRef.current.filters,
      ...textRef.current,
      page: 1,
    };
    pushListHref(href, merged);
  }

  function scheduleTextFilterCommit() {
    clearTextFilterDebounce();
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      commitTextFiltersToUrl();
    }, QUOTE_TEXT_FILTER_DEBOUNCE_MS);
  }

  function onTextFilterEdit() {
    navGenerationRef.current += 1;
    scheduleTextFilterCommit();
  }

  useEffect(() => {
    const echo = resolveQuoteListUrlEcho(
      filters,
      textRef.current,
      pendingNavRef.current,
      navGenerationRef.current
    );
    if (echo === "ack_own") {
      if (
        pendingNavRef.current &&
        pendingNavRef.current.generation === navGenerationRef.current
      ) {
        pendingNavRef.current = null;
      }
      return;
    }
    if (echo === "stale_recommit") {
      commitTextFiltersToUrl();
      return;
    }
    if (debounceTimerRef.current !== null) return;
    const intendedHref = quoteListHrefForTextFilters(filters, textRef.current);
    if (intendedHref !== quoteListQuery(filters) && pendingNavRef.current !== null) {
      commitTextFiltersToUrl();
      return;
    }
    if (document.activeElement === qInputRef.current) return;
    setQ(filters.q);
  }, [filters.q, filters]);

  useEffect(() => {
    const onPopState = () => {
      clearTextFilterDebounce();
      const params = Object.fromEntries(new URLSearchParams(window.location.search));
      const parsed = parseQuoteListFilters(params);
      navGenerationRef.current += 1;
      pendingNavRef.current = null;
      setQ(parsed.q);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function navigate(next: Partial<QuoteListFilters>) {
    const base = snapshotRef.current;
    const merged: QuoteListFilters = {
      ...base.filters,
      q: next.q ?? base.q,
      client: next.client ?? base.filters.client,
      min: next.min ?? base.filters.min,
      max: next.max ?? base.filters.max,
      from: next.from ?? base.dates.from,
      to: next.to ?? base.dates.to,
      updatedFrom:
        next.from !== undefined || next.to !== undefined
          ? ""
          : base.filters.updatedFrom,
      product: base.filters.product,
      status: next.status ?? base.filters.status,
      gst: next.gst ?? base.filters.gst,
      assist: next.assist ?? base.filters.assist,
      owner: next.owner ?? base.filters.owner,
      sort: next.sort ?? base.filters.sort,
      dir: next.dir ?? base.filters.dir,
      page: 1,
    };
    snapshotRef.current = {
      filters: merged,
      dates: { from: merged.from, to: merged.to },
      q: merged.q,
    };
    const href = quoteListQuery(merged);
    navGenerationRef.current += 1;
    pushListHref(href, merged);
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    navigate({ q });
  }

  function commitDates(from: string, to: string) {
    setDates({ from, to });
    setCustomOpen(false);
    navigate({ from, to, q });
  }

  const activePreset = quoteListDatePresetFromRange(dates.from, dates.to);

  function selectDatePreset(preset: QuoteListDatePreset) {
    if (preset === "custom") {
      setCustomOpen((open) => !open);
      return;
    }
    const range = quoteListDateRangeForPreset(preset);
    commitDates(range.from, range.to);
  }

  useLayoutEffect(() => {
    if (!customOpen) {
      setCustomPanelPos({ top: 0, left: 0, ready: false });
      return;
    }
    const place = () => {
      const anchor = customRangeRef.current;
      if (!anchor) return;
      const box = anchor.getBoundingClientRect();
      const width = Math.min(640, window.innerWidth - 16);
      const left = Math.max(8, Math.min(box.left, window.innerWidth - width - 8));
      const height = customPanelRef.current?.getBoundingClientRect().height ?? 0;
      let top = box.bottom + 8;
      if (height > 0 && top + height > window.innerHeight - 8) {
        top = Math.max(8, window.innerHeight - height - 8);
      }
      setCustomPanelPos({ top, left, ready: height > 0 });
    };
    place();
    let observer: ResizeObserver | null = null;
    const frame = window.requestAnimationFrame(() => {
      place();
      const panel = customPanelRef.current;
      if (!panel || typeof ResizeObserver === "undefined") return;
      observer = new ResizeObserver(place);
      observer.observe(panel);
    });
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [customOpen]);

  useEffect(() => {
    if (!customOpen) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (customRangeRef.current?.contains(target)) return;
      if (customPanelRef.current?.contains(target)) return;
      setCustomOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCustomOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [customOpen]);

  return (
    <form onSubmit={onSubmit} autoComplete="off" className="shrink-0 px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex shrink-0 items-center gap-2">
          <h1 className="text-lg font-semibold tracking-tight text-dark-primary">Quotes</h1>
          <span className="rounded-full bg-dark-secondary/8 px-2 py-0.5 text-xs font-medium tabular-nums text-mid-green">
            {quoteListHeaderCountLabel(filtered, total, scopeTotal)}
          </span>
          {needsHelpCount > 0 ? (
            <Link
              href="/quotes?assist=1"
              className="rounded-full bg-dark-primary/10 px-2 py-0.5 text-[11px] font-medium text-dark-primary hover:bg-dark-primary/15"
            >
              {needsHelpCount} assist
            </Link>
          ) : null}
        </div>

        <div
          ref={customRangeRef}
          className="relative inline-flex flex-wrap items-center rounded-full border border-dark-primary/10 bg-white p-0.5 text-xs sm:text-[13px]"
        >
          {QUOTE_LIST_DATE_PRESETS.map((preset, idx) => {
            const selected =
              preset.value === "custom"
                ? activePreset === "custom" || customOpen
                : activePreset === preset.value && !customOpen;
            return (
              <div key={preset.value} className="flex items-center">
                {idx > 0 ? (
                  <span className="px-0.5 text-dark-primary/25" aria-hidden>
                    |
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => selectDatePreset(preset.value)}
                  className={`rounded-full px-2.5 py-1.5 font-medium transition ${
                    selected
                      ? "bg-dark-secondary/[0.08] text-dark-primary"
                      : "text-mid-green hover:text-dark-primary"
                  }`}
                  aria-pressed={selected}
                >
                  {preset.label}
                </button>
              </div>
            );
          })}
          {customOpen
            ? createPortal(
                <QuotesDateRangePanel
                  panelRef={customPanelRef}
                  style={{
                    top: customPanelPos.top,
                    left: customPanelPos.left,
                    opacity: customPanelPos.ready ? 1 : 0,
                  }}
                  from={dates.from}
                  to={dates.to}
                  onApply={commitDates}
                  onCancel={() => setCustomOpen(false)}
                />,
                document.body
              )
            : null}
        </div>

        <div className="relative min-w-[12rem] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mid-green/70"
            strokeWidth={1.5}
          />
          <input
            ref={qInputRef}
            type="search"
            name="q"
            value={q}
            autoComplete="off"
            onChange={(e) => {
              const value = e.target.value;
              setQ(value);
              textRef.current = { ...textRef.current, q: value };
              onTextFilterEdit();
            }}
            placeholder="Search quotes"
            aria-label="Search quotes"
            className="h-9 w-full rounded-full border border-dark-primary/10 bg-white pl-9 pr-3 text-sm outline-none placeholder:text-mid-green/60 focus:ring-1 focus:ring-mid-green/30"
          />
        </div>

        {perms.canViewAllQuotes ? (
        <select
          name="owner"
          value={filters.owner}
          onChange={(e) => navigate({ owner: e.target.value, q })}
          aria-label="Owner"
          className={`${fieldClass} w-auto min-w-[8rem] shrink-0 pr-8`}
        >
          <option value="">All owners</option>
          <option value="unassigned">Unassigned</option>
          {ownerUsers.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name || u.email}
            </option>
          ))}
        </select>
        ) : null}

        <select
          name="gst"
          value={filters.gst}
          onChange={(e) => navigate({ gst: e.target.value, q })}
          aria-label="GST"
          className={`${fieldClass} w-auto min-w-[6.5rem] shrink-0 pr-8`}
        >
          <option value="">GST</option>
          <option value="yes">With GST</option>
          <option value="no">Without GST</option>
        </select>

        {filtered ? (
          <Link
            href="/quotes"
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-sm text-mid-green hover:bg-light-green/15"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            Clear
          </Link>
        ) : null}

        <div className="ml-auto flex shrink-0 items-center">
          <QuotesNewButton />
        </div>
      </div>
    </form>
  );
}
