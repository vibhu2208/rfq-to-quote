"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Money, StatusBadge } from "@/components/ui";
import { QuoteRowActions } from "@/components/quote-row-actions";
import { QuoteRemarksField } from "@/components/quote-remarks-field";
import { LeadDetailDrawer } from "@/components/leads/lead-detail-drawer";
import { formatQuoteListUpdated } from "@/lib/quote-format";
import {
  quoteLeadSourceDetail,
  quoteSourceLabel,
  type QuoteListLead,
} from "@/lib/quote-source";
import {
  QuotesDateTimeColumnFilter,
  QuotesSourceColumnFilter,
  QuotesStatusColumnFilter,
} from "@/components/quotes-column-filters";
import { fetchLeadUsers, leadsKeys } from "@/lib/leads/query";
import {
  quoteListFooterAggregateLabel,
  quoteListHasFilters,
  quoteListNextSort,
  quoteListQuery,
  quoteListShouldClientSort,
  quoteListSortQuery,
  replaceQuoteListUrl,
  sortQuoteListRows,
  type QuoteListFilters,
  type QuoteListSort,
} from "@/lib/quote-list";
import { quoteListBulkSelectionKey } from "@/lib/list-bulk-selection";
import { QuotesListPreviewHost } from "@/components/quotes-list-preview-host";
import { useDismissOnEscape } from "@/lib/dialog-dismiss";
import {
  closeQuoteListPreviewLocation,
  currentQuoteListLocation,
  useQuoteListPreviewUrl,
} from "@/lib/quote-list-preview-url";

const QUOTE_PAGER_PREV =
  "inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-dark-primary/15 bg-white px-3 text-xs font-semibold text-dark-primary shadow-sm transition hover:border-dark-primary/30 hover:bg-dark-secondary/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary/25";
const QUOTE_PAGER_NEXT =
  "inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-dark-primary px-3 text-xs font-semibold text-background shadow-sm transition hover:bg-dark-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary/35 focus-visible:ring-offset-2";
const QUOTE_PAGER_DISABLED =
  "inline-flex h-8 shrink-0 cursor-not-allowed items-center gap-1 rounded-full border border-dark-primary/15 bg-white px-3 text-xs font-semibold text-mid-green";

function SortHeader({
  column,
  label,
  filters,
  align,
  onSort,
}: {
  column: QuoteListSort;
  label: string;
  filters: QuoteListFilters;
  align?: "right";
  onSort: (column: QuoteListSort) => void;
}) {
  const defaultUpdatedDesc = !filters.sort && column === "updated";
  const active = filters.sort === column || defaultUpdatedDesc;
  const dir = filters.sort === column ? filters.dir : defaultUpdatedDesc ? "desc" : filters.dir;
  const arrow = active ? (dir === "asc" ? " ↑" : " ↓") : "";
  return (
    <th
      className={`overflow-hidden px-1.5 py-2 text-xs font-bold uppercase ${align === "right" ? "text-right" : ""}`}
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex max-w-full items-center gap-0.5 uppercase hover:text-dark-primary ${
          align === "right" ? "w-full justify-end" : ""
        }`}
        title={`Sort by ${label.toLowerCase()}`}
      >
        <span>{label}</span>
        <span className="shrink-0 text-[10px]">{arrow || " ↕"}</span>
      </button>
    </th>
  );
}

export type QuotesListRow = {
  id: string;
  quoteNumber: string;
  quoteName: string;
  remarks: string;
  status: string;
  displayStatus?: string;
  source: string;
  lead: QuoteListLead | null;
  buyerCompany: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerAddress: string;
  buyerState: string;
  needsAssistance: boolean;
  lastReplyIntent: string | null;
  sentAt: string | null;
  issuedAt: string | null;
  updatedAt: string;
  grandTotal: number;
  ownerName?: string;
  createdAt: string;
  attachmentCount: number;
  lines: Array<{
    aliasName: string;
    description: string;
    qty: number;
    unitPrice: number;
    discountPercent: number;
  }>;
};

function QuotesLeadDrawerHost({
  leadId,
  onClose,
}: {
  leadId: string;
  onClose: () => void;
}) {
  const { data: users = [] } = useQuery({
    queryKey: leadsKeys.users(),
    queryFn: fetchLeadUsers,
    staleTime: 5 * 60_000,
  });
  return (
    <LeadDetailDrawer leadId={leadId} open onClose={onClose} users={users} />
  );
}

function QuoteSourceCell({
  source,
  lead,
  onOpenLead,
}: {
  source: string;
  lead: QuoteListLead | null;
  onOpenLead: (leadId: string) => void;
}) {
  const label = quoteSourceLabel(source);
  if (!lead) {
    return (
      <span className="block truncate" title={label}>
        {label}
      </span>
    );
  }
  const detail = quoteLeadSourceDetail(lead);
  return (
    <button
      type="button"
      onClick={() => onOpenLead(lead.id)}
      aria-label={`Open lead ${lead.leadNumber}`}
      title={`${label} · ${detail}`}
      className="block w-full min-w-0 text-left hover:text-mid-green"
    >
      <span className="block truncate">{label}</span>
      <span className="mt-0.5 block truncate text-xs text-mid-green">{detail}</span>
    </button>
  );
}

function replyLabel(quote: { lastReplyIntent: string | null; sentAt: string | null }) {
  if (quote.lastReplyIntent) return quote.lastReplyIntent.replaceAll("_", " ").toLowerCase();
  if (quote.sentAt) return "Awaiting";
  return "";
}

function QuoteListDateTimeCell({ value }: { value: string }) {
  const formatted = formatQuoteListUpdated(value);
  if (formatted === "—") {
    return <span className="text-mid-green/60">—</span>;
  }
  const comma = formatted.lastIndexOf(", ");
  const day = comma >= 0 ? formatted.slice(0, comma) : formatted;
  const time = comma >= 0 ? formatted.slice(comma + 2) : "";
  return (
    <span className="block min-w-0 leading-tight" title={formatted}>
      <span className="block truncate">{day}</span>
      {time ? (
        <span className="block truncate text-[11px] text-mid-green/75">{time}</span>
      ) : null}
    </span>
  );
}

export function QuotesListTable({
  quotes,
  filters,
  total,
  filteredTotal,
  fromRow,
  toRow,
  pageCount,
  onListNavigate,
  onBulkSuccess,
  loading = false,
}: {
  quotes: QuotesListRow[];
  filters: QuoteListFilters;
  total: number;
  filteredTotal: number;
  fromRow: number;
  toRow: number;
  pageCount: number;
  onListNavigate?: (href: string, filters: QuoteListFilters) => void;
  onBulkSuccess?: (message: string) => void;
  loading?: boolean;
}) {
  const listValueLabel = quoteListFooterAggregateLabel(quoteListHasFilters(filters));
  const router = useRouter();
  const [isSortNavPending, startRouterTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [statusPatches, setStatusPatches] = useState<Record<string, { status: string; displayStatus: string }>>({});
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState("");
  const [optimisticSort, setOptimisticSort] = useState<{
    sort: QuoteListSort;
    dir: "asc" | "desc";
  } | null>(null);
  const [drawerLeadId, setDrawerLeadId] = useState<string | null>(null);
  const [listPreviewId, setListPreviewId] = useState<string | null>(null);
  const { openPreview, closePreview } = useQuoteListPreviewUrl(setListPreviewId);

  const closeListPreview = () => {
    const cleaned = closeQuoteListPreviewLocation();
    closePreview();
    router.replace(cleaned, { scroll: false });
  };

  const openListPreview = (quoteId: string) => {
    openPreview(quoteId);
    router.replace(currentQuoteListLocation(), { scroll: false });
  };

  useDismissOnEscape(Boolean(listPreviewId), closeListPreview);

  const sortOverride = useMemo(() => {
    if (!optimisticSort) return null;
    const serverCaughtUp =
      filters.sort === optimisticSort.sort &&
      filters.dir === optimisticSort.dir &&
      filters.page === 1;
    return serverCaughtUp ? null : optimisticSort;
  }, [optimisticSort, filters]);

  const displayFilters = useMemo((): QuoteListFilters => {
    if (!sortOverride) return filters;
    return { ...filters, sort: sortOverride.sort, dir: sortOverride.dir, page: 1 };
  }, [filters, sortOverride]);

  const bulkSelectionKey = quoteListBulkSelectionKey(displayFilters);
  const prevBulkSelectionKeyRef = useRef(bulkSelectionKey);
  useEffect(() => {
    if (prevBulkSelectionKeyRef.current === bulkSelectionKey) return;
    prevBulkSelectionKeyRef.current = bulkSelectionKey;
    setSelected(new Set());
  }, [bulkSelectionKey]);

  const patchedQuotes = useMemo(
    () =>
      quotes.map((q) => {
        const patch = statusPatches[q.id];
        if (!patch || patch.status === q.status) return q;
        return { ...q, status: patch.status, displayStatus: patch.displayStatus };
      }),
    [quotes, statusPatches]
  );

  const canClientSort = quoteListShouldClientSort(total, quotes.length);

  const displayQuotes = useMemo(() => {
    if (!sortOverride) return patchedQuotes;
    if (!canClientSort) return patchedQuotes;
    return sortQuoteListRows(patchedQuotes, displayFilters);
  }, [patchedQuotes, sortOverride, displayFilters, canClientSort]);

  const sortPending = Boolean(sortOverride) && isSortNavPending && !canClientSort;

  function applyListHref(href: string, nextFilters: QuoteListFilters) {
    if (onListNavigate) {
      onListNavigate(href, nextFilters);
      return;
    }
    replaceQuoteListUrl(href);
    startRouterTransition(() => {
      router.replace(href, { scroll: false });
    });
  }

  function handleSort(column: QuoteListSort) {
    setSelected(new Set());
    const { sort, dir } = quoteListNextSort(filters, column);
    setOptimisticSort({ sort, dir });
    const next = { ...filters, sort, dir, page: 1 };
    applyListHref(quoteListSortQuery(filters, column), next);
  }

  function handleFilter(patch: Partial<QuoteListFilters>) {
    setSelected(new Set());
    const next = { ...filters, ...patch, page: 1 };
    if (typeof patch.created === "string") {
      next.created = patch.created.trim().slice(0, 16);
    }
    if (typeof patch.updatedAt === "string") {
      next.updatedAt = patch.updatedAt.trim().slice(0, 16);
    }
    applyListHref(quoteListQuery(next), next);
  }

  function goToPage(page: number) {
    setSelected(new Set());
    const next = { ...filters, page };
    applyListHref(quoteListQuery(next, page), next);
  }

  const allSelected = displayQuotes.length > 0 && displayQuotes.every((q) => selected.has(q.id));
  const someSelected = selected.size > 0;

  function toggleAll() {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(displayQuotes.map((q) => q.id)));
  }

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function bulkStatus(status: string) {
    if (selected.size === 0) return;
    setBulkBusy(true);
    setBulkError("");
    try {
      const res = await fetch("/api/quotes/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [...selected], action: "status", status }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; updated?: number };
      if (!res.ok) throw new Error(data.error || "Bulk update failed");
      const ids = [...selected];
      setStatusPatches((prev) => {
        const next = { ...prev };
        for (const id of ids) {
          next[id] = { status, displayStatus: status };
        }
        return next;
      });
      setSelected(new Set());
      const label =
        status === "UNDER_NEGOTIATION"
          ? "Marked under negotiation"
          : status === "DRAFT"
            ? "Marked draft"
            : "Quotes updated";
      onBulkSuccess?.(
        typeof data.updated === "number"
          ? `${label} (${data.updated})`
          : label
      );
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : "Bulk update failed");
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <>
      {someSelected ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-light-green/20 bg-light-green/10 px-3 py-2 text-xs">
          <span className="font-medium text-dark-primary">{selected.size} selected</span>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => void bulkStatus("DRAFT")}
            className="rounded-full bg-white px-2.5 py-1 font-medium text-mid-green ring-1 ring-light-green/40 hover:bg-light-green/20 disabled:opacity-50"
          >
            Mark draft
          </button>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => void bulkStatus("UNDER_NEGOTIATION")}
            className="rounded-full bg-white px-2.5 py-1 font-medium text-mid-green ring-1 ring-light-green/40 hover:bg-light-green/20 disabled:opacity-50"
          >
            Mark negotiation
          </button>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="rounded-full px-2.5 py-1 text-mid-green hover:bg-white/60"
          >
            Clear
          </button>
          {bulkError ? <span className="text-red-800">{bulkError}</span> : null}
        </div>
      ) : null}

      <QuotesTableBody
        quotes={displayQuotes}
        filters={displayFilters}
        allSelected={allSelected}
        toggleAll={toggleAll}
        toggleOne={toggleOne}
        selected={selected}
        onSort={handleSort}
        onFilter={handleFilter}
        sortPending={sortPending || loading}
        onOpenLead={setDrawerLeadId}
        onOpenPreview={openListPreview}
      />

      <QuotesListPreviewHost
        key={listPreviewId ?? "closed"}
        previewId={listPreviewId}
        quotes={patchedQuotes}
        onClose={closeListPreview}
      />
      {drawerLeadId ? (
        <QuotesLeadDrawerHost
          leadId={drawerLeadId}
          onClose={() => setDrawerLeadId(null)}
        />
      ) : null}

      {total > 0 ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-light-green/20 px-3 py-2 pr-3 sm:pr-44 text-xs text-mid-green">
          <p>
            {fromRow}–{toRow} of {total}
            <span className="mx-2 text-light-green">·</span>
            {listValueLabel} <Money value={filteredTotal} />
          </p>
          {pageCount > 1 ? (
            <nav
              aria-label="Quotes pagination"
              className="ml-auto flex items-center gap-1.5"
            >
              {displayFilters.page > 1 ? (
                onListNavigate ? (
                  <button
                    type="button"
                    onClick={() => goToPage(displayFilters.page - 1)}
                    className={QUOTE_PAGER_PREV}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.25} />
                    Previous
                  </button>
                ) : (
                  <Link
                    href={quoteListQuery(displayFilters, displayFilters.page - 1)}
                    className={QUOTE_PAGER_PREV}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.25} />
                    Previous
                  </Link>
                )
              ) : (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className={QUOTE_PAGER_DISABLED}
                >
                  <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.25} />
                  Previous
                </button>
              )}
              <span className="min-w-[3.25rem] rounded-full bg-dark-primary/[0.06] px-2 py-1 text-center text-[11px] font-semibold tabular-nums text-dark-primary">
                {displayFilters.page} / {pageCount}
              </span>
              {displayFilters.page < pageCount ? (
                onListNavigate ? (
                  <button
                    type="button"
                    onClick={() => goToPage(displayFilters.page + 1)}
                    className={QUOTE_PAGER_NEXT}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.25} />
                  </button>
                ) : (
                  <Link
                    href={quoteListQuery(displayFilters, displayFilters.page + 1)}
                    className={QUOTE_PAGER_NEXT}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.25} />
                  </Link>
                )
              ) : (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className={QUOTE_PAGER_DISABLED}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.25} />
                </button>
              )}
            </nav>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function QuotesTableBody({
  quotes,
  filters,
  allSelected,
  toggleAll,
  toggleOne,
  selected,
  onSort,
  onFilter,
  sortPending,
  onOpenLead,
  onOpenPreview,
}: {
  quotes: QuotesListRow[];
  filters: QuoteListFilters;
  allSelected: boolean;
  toggleAll: () => void;
  toggleOne: (id: string) => void;
  selected: Set<string>;
  onSort: (column: QuoteListSort) => void;
  onFilter: (patch: Partial<QuoteListFilters>) => void;
  sortPending: boolean;
  onOpenLead: (leadId: string) => void;
  onOpenPreview: (quoteId: string) => void;
}) {
  const empty = quotes.length === 0;
  return (
    <div
      className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
      aria-busy={sortPending || undefined}
    >
      {sortPending ? (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden bg-dark-secondary/15"
          role="progressbar"
          aria-label="Loading sorted quotes"
        >
          <div className="nav-progress-bar h-full w-1/3 bg-mid-green" />
        </div>
      ) : null}
      <table className="w-full table-fixed text-left text-sm">
        <colgroup>
          <col className="w-8" />
          <col className="w-[12%]" />
          <col className="w-[10%]" />
          <col className="w-[11%]" />
          <col className="w-[12%]" />
          <col className="w-[14%]" />
          <col className="w-[11%]" />
          <col className="w-[8%]" />
          <col className="w-[9%]" />
          <col className="w-[13%]" />
        </colgroup>
        <thead className="sticky top-0 z-10 border-t border-light-green/20 bg-[#fbfaf6] text-[11px] uppercase text-dark-primary">
          <tr>
            <th className="overflow-hidden px-1.5 py-2">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                aria-label="Select all quotes on this page"
                className="rounded border-light-green/50"
              />
            </th>
            <SortHeader column="number" label="Quote" filters={filters} onSort={onSort} />
            <th className="overflow-hidden px-1.5 py-2 text-xs font-bold uppercase">
              <span className="uppercase">Buyer</span>
            </th>
            <th className="overflow-hidden px-1.5 py-2 text-xs font-bold uppercase">
              <div className="flex min-w-0 items-center gap-0.5">
                <span className="uppercase">Status</span>
                <QuotesStatusColumnFilter
                  value={filters.status}
                  assist={filters.assist}
                  onChange={({ status, assist }) => onFilter({ status, assist })}
                />
              </div>
            </th>
            <th className="overflow-hidden px-1.5 py-2 text-xs font-bold uppercase">
              <div className="flex min-w-0 items-center gap-0.5">
                <span className="uppercase">Created</span>
                <QuotesDateTimeColumnFilter
                  column="Created"
                  value={filters.created}
                  onChange={(created) => onFilter({ created })}
                />
              </div>
            </th>
            <th
              className="overflow-hidden px-1.5 py-2 text-xs font-bold uppercase"
              aria-sort={
                filters.sort === "updated" || !filters.sort
                  ? filters.sort === "updated"
                    ? filters.dir === "asc"
                      ? "ascending"
                      : "descending"
                    : "descending"
                  : "none"
              }
            >
              <div className="flex min-w-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => onSort("updated")}
                  className="inline-flex shrink-0 items-center gap-0.5 uppercase hover:text-dark-primary"
                  title="Sort by updated"
                >
                  <span>Updated</span>
                  <span className="shrink-0 text-[10px]">
                    {filters.sort === "updated" || !filters.sort
                      ? (filters.sort === "updated" ? filters.dir : "desc") === "asc"
                        ? " ↑"
                        : " ↓"
                      : " ↕"}
                  </span>
                </button>
                <QuotesDateTimeColumnFilter
                  column="Updated"
                  value={filters.updatedAt}
                  onChange={(updatedAt) => onFilter({ updatedAt })}
                />
              </div>
            </th>
            <th className="overflow-hidden px-1.5 py-2 text-xs font-bold uppercase">
              <div className="flex min-w-0 items-center gap-0.5">
                <span className="uppercase">Source</span>
                <QuotesSourceColumnFilter
                  value={filters.source}
                  onChange={(source) => onFilter({ source })}
                />
              </div>
            </th>
            <SortHeader column="total" label="Total" filters={filters} align="right" onSort={onSort} />
            <th className="overflow-hidden px-1.5 py-2 text-xs font-bold uppercase">
              <span className="uppercase">Remarks</span>
            </th>
            <th className="overflow-hidden px-1.5 py-2 text-right text-xs font-bold uppercase">
              <span className="uppercase">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody
          className={sortPending ? "opacity-50" : undefined}
        >
          {empty ? (
            <tr>
              <td colSpan={10} className="px-3 py-12 text-center text-sm text-mid-green">
                {quoteListHasFilters(filters)
                  ? "No quotes match these filters."
                  : "No quotes on this page."}
              </td>
            </tr>
          ) : (
            quotes.map((q) => {
              const reply = replyLabel(q);
              return (
                <tr
                  key={q.id}
                  className={`border-t border-light-green/15 hover:bg-light-green/10 ${
                    q.needsAssistance ? "bg-dark-primary/[0.04]" : ""
                  }`}
                >
                  <td className="overflow-hidden px-1.5 py-2 align-middle">
                    <input
                      type="checkbox"
                      checked={selected.has(q.id)}
                      onChange={() => toggleOne(q.id)}
                      aria-label={`Select ${q.quoteNumber}`}
                      className="rounded border-light-green/50"
                    />
                  </td>
                  <td className="overflow-hidden px-1.5 py-2 align-middle">
                    <Link href={`/quotes/${q.id}`} className="block min-w-0 hover:text-mid-green">
                      <span className="inline-flex max-w-full items-center gap-1">
                        <span className="truncate font-medium">{q.quoteNumber}</span>
                        {q.needsAssistance ? (
                          <span className="shrink-0 rounded px-1 py-0.5 text-[10px] font-semibold uppercase tracking-wide bg-dark-primary/15 text-dark-primary">
                            Assist
                          </span>
                        ) : null}
                      </span>
                      {q.quoteName?.trim() ? (
                        <span className="mt-0.5 block truncate text-xs text-mid-green">
                          {q.quoteName}
                        </span>
                      ) : null}
                      {q.ownerName ? (
                        <span className="mt-0.5 block truncate text-[11px] text-mid-green">
                          {q.ownerName}
                        </span>
                      ) : null}
                    </Link>
                  </td>
                  <td className="overflow-hidden px-1.5 py-2 align-middle">
                    <span
                      className="block truncate"
                      title={q.buyerCompany || q.buyerName || undefined}
                    >
                      {q.buyerCompany || q.buyerName || (
                        <span className="text-mid-green/60">—</span>
                      )}
                    </span>
                  </td>
                  <td className="overflow-hidden px-1.5 py-2 align-middle">
                    <StatusBadge
                      status={q.displayStatus ?? q.status}
                      label={
                        (q.displayStatus ?? q.status) === "UNDER_NEGOTIATION"
                          ? "Negotiation"
                          : undefined
                      }
                    />
                    {reply ? (
                      <span className="mt-0.5 block truncate text-[11px] text-mid-green">
                        {reply}
                      </span>
                    ) : null}
                  </td>
                  <td className="max-w-0 overflow-hidden px-1.5 py-2 align-middle text-xs text-mid-green">
                    <QuoteListDateTimeCell value={q.createdAt} />
                  </td>
                  <td className="max-w-0 overflow-hidden px-1.5 py-2 align-middle text-xs text-mid-green">
                    <QuoteListDateTimeCell value={q.updatedAt} />
                  </td>
                  <td className="overflow-hidden px-1.5 py-2 align-middle">
                    <QuoteSourceCell
                      source={q.source}
                      lead={q.lead}
                      onOpenLead={onOpenLead}
                    />
                  </td>
                  <td className="overflow-hidden whitespace-nowrap px-1.5 py-2 align-middle text-right text-xs font-medium tabular-nums">
                    <Money value={q.grandTotal} />
                  </td>
                  <td className="overflow-hidden px-1.5 py-1.5 align-middle">
                    <QuoteRemarksField
                      quoteId={q.id}
                      initialValue={q.remarks}
                      label={`Remarks for ${q.quoteNumber}`}
                    />
                  </td>
                  <td className="overflow-hidden px-1 py-1.5 align-middle">
                    <QuoteRowActions
                      quote={{
                        id: q.id,
                        quoteNumber: q.quoteNumber,
                        quoteName: q.quoteName,
                        updatedAt: q.updatedAt,
                        buyerEmail: q.buyerEmail,
                        buyerPhone: q.buyerPhone,
                        buyerCompany: q.buyerCompany,
                        buyerAddress: q.buyerAddress,
                        buyerState: q.buyerState,
                      }}
                      lines={q.lines}
                      attachmentCount={q.attachmentCount}
                      onOpenPreview={() => onOpenPreview(q.id)}
                    />
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}