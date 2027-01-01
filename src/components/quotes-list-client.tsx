"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { QuotesFilters } from "@/components/quotes-filters";
import { QuotesListTable, type QuotesListRow } from "@/components/quotes-list-table";
import {
  parseQuoteListFilters,
  quoteListQuery,
  type QuoteListFilters,
} from "@/lib/quote-list";
import { replaceQuoteListUrl } from "@/lib/quote-list";
import type { QuotesListPagePayload } from "@/lib/quotes-list-page-data";
import { useToast } from "@/components/app-toast";

function serializeQuoteListPageFilters(filters: QuoteListFilters): string {
  return quoteListQuery(filters);
}

async function fetchQuotesListPage(
  filters: QuoteListFilters,
  signal?: AbortSignal
): Promise<QuotesListPagePayload> {
  const href = serializeQuoteListPageFilters(filters);
  const qMark = href.indexOf("?");
  const path = qMark >= 0 ? href.slice(qMark + 1) : "";
  const res = await fetch(
    path ? `/api/quotes/list?${path}` : "/api/quotes/list",
    { signal }
  );
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      typeof body.error === "string" ? body.error : "Failed to load quotes"
    );
  }
  return res.json() as Promise<QuotesListPagePayload>;
}

export function QuotesListClient({
  initial,
}: {
  initial: QuotesListPagePayload;
}) {
  const [filters, setFilters] = useState(initial.filters);

  const { data, isFetching, isPlaceholderData } = useQuery({
    queryKey: ["quotes", "list", serializeQuoteListPageFilters(filters)],
    queryFn: ({ signal }) => fetchQuotesListPage(filters, signal),
    placeholderData: (previousData, previousQuery) => {
      if (!previousData || !previousQuery) return previousData;
      const prevKey = String(previousQuery.queryKey[2] ?? "");
      const prevQs = prevKey.startsWith("?") ? prevKey.slice(1) : prevKey;
      const prevPage = parseQuoteListFilters(
        Object.fromEntries(new URLSearchParams(prevQs))
      ).page;
      if (prevPage !== filters.page) return undefined;
      return previousData;
    },
    initialData: initial,
    staleTime: 0,
  });

  const payload = data ?? initial;
  const listNavigate = useCallback((href: string, nextFilters: QuoteListFilters) => {
    replaceQuoteListUrl(href);
    setFilters(nextFilters);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseQuoteListFilters(
        Object.fromEntries(new URLSearchParams(window.location.search))
      );
      setFilters(parsed);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const quotes = payload.quotes as QuotesListRow[];
  const tableBusy = isFetching && isPlaceholderData;
  const { toast } = useToast();

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-white/80 shadow-[0_4px_16px_rgba(11,43,38,0.06)]">
      <QuotesFilters
        filters={filters}
        total={payload.total}
        scopeTotal={payload.scopeTotal}
        needsHelpCount={payload.needsHelpCount}
        onListNavigate={listNavigate}
      />

      {quotes.length === 0 && !payload.filtered ? (
        <QuotesEmptyState
          filtered={payload.filtered}
          filterWarning={payload.filterWarning}
        />
      ) : (
        <QuotesListTable
          quotes={quotes}
          filters={filters}
          total={payload.total}
          filteredTotal={payload.filteredTotal}
          fromRow={payload.fromRow}
          toRow={payload.toRow}
          pageCount={payload.pageCount}
          onListNavigate={listNavigate}
          onBulkSuccess={(message) => toast(message)}
          loading={tableBusy}
        />
      )}
    </div>
  );
}

function QuotesEmptyState({
  filtered,
  filterWarning,
}: {
  filtered: boolean;
  filterWarning: string | null;
}) {
  return (
    <div className="px-3 py-12 text-center text-sm text-mid-green">
      {filtered ? (
        <>
          {filterWarning ? (
            <span className="mb-2 block text-amber-900">{filterWarning}</span>
          ) : null}
          No quotes match these filters.{" "}
          <Link href="/quotes" className="underline">
            Clear filters
          </Link>
        </>
      ) : (
        <>
          No quotes yet.{" "}
          <Link href="/quotes/generate" className="underline">
            Generate from a requirement
          </Link>
          ,{" "}
          <Link href="/quotes/new" className="underline">
            start blank
          </Link>
          , or use New → Import CSV / Excel.
        </>
      )}
    </div>
  );
}