"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Money, StatusBadge } from "@/components/ui";
import { BillingListFilterBar } from "@/components/billing-list-filter-bar";
import {
  PROFORMA_LIST_STATUS_FILTERS,
  billingListFiltersActive,
  billingListStatusCounts,
  billingListToolbarClearFiltersVisible,
  filterBillingListRows,
  billingListRowCountSummary,
  type BillingListStatusFilter,
} from "@/lib/billing-list-filter";
import {
  buildBillingListCommittedSearch,
  billingListStatusUrlNeedsNormalize,
  billingListUrlPath,
  parseBillingListStatusParam,
  parseBillingListUrlState,
  patchBillingListStatusParam,
} from "@/lib/billing-list-url";
import { useBillingListDebouncedQuery } from "@/lib/use-billing-list-debounced-query";
import { useBillingListUrlCommit } from "@/lib/use-billing-list-url-commit";
import {
  type ListUrlEchoGuardRef,
  useListSearchParamsSync,
} from "@/lib/use-list-search-params-sync";
import { format } from "date-fns";

export type ProformaListRow = {
  id: string;
  number: string;
  partyName: string;
  partyCode?: string | null;
  status: string;
  displayStatus: string;
  quoteNumber: string | null;
  quoteId: string | null;
  issueDate: Date | string;
  total: number;
  rowStripe: boolean;
};

export function ProformasListTable({ rows }: { rows: ProformaListRow[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    query,
    debouncedQuery,
    setQuery,
    applyQueryFromUrl,
    clearQuery,
    isQueryDebounceActive,
  } = useBillingListDebouncedQuery(searchParams.get("q") || "");
  const [statusFilter, setStatusFilter] = useState(() =>
    parseBillingListStatusParam(
      searchParams.get("status"),
      PROFORMA_LIST_STATUS_FILTERS
    )
  );
  const debouncedQueryRef = useRef(debouncedQuery);
  const statusFilterRef = useRef(statusFilter);
  debouncedQueryRef.current = debouncedQuery;
  statusFilterRef.current = statusFilter;

  const listUrlEchoGuardRef = useRef<ListUrlEchoGuardRef["current"]>(null);

  const noteListUrlWrite = useListSearchParamsSync<{
    q: string;
    status: BillingListStatusFilter;
  }>({
    searchParams,
    parseFromUrl: useCallback(
      (params) => parseBillingListUrlState(params, PROFORMA_LIST_STATUS_FILTERS),
      []
    ),
    applyFromUrl: useCallback((parsed) => {
      applyQueryFromUrl(parsed.q);
      setStatusFilter(parsed.status);
    }, [applyQueryFromUrl]),
    buildCommittedSearch: useCallback(
      () =>
        buildBillingListCommittedSearch({
          q: debouncedQueryRef.current,
          status: statusFilterRef.current,
        }),
      []
    ),
    isQueryDebounceActive,
    listUrlEchoGuardRef,
  });

  useEffect(() => {
    const rawStatus = searchParams.get("status");
    if (
      !billingListStatusUrlNeedsNormalize(rawStatus, PROFORMA_LIST_STATUS_FILTERS)
    ) {
      return;
    }
    const params = new URLSearchParams(searchParams.toString());
    patchBillingListStatusParam(
      params,
      parseBillingListStatusParam(rawStatus, PROFORMA_LIST_STATUS_FILTERS)
    );
    noteListUrlWrite(params);
    router.replace(billingListUrlPath("/proformas", params));
  }, [router, searchParams, noteListUrlWrite]);

  const replaceListUrl = useBillingListUrlCommit({
    pathname: "/proformas",
    searchParams,
    query: debouncedQuery,
    statusFilter,
    noteListUrlWrite,
    router,
    listUrlEchoGuard: useCallback(
      () => listUrlEchoGuardRef.current?.() ?? "idle",
      []
    ),
  });

  const statusCounts = useMemo(
    () => billingListStatusCounts(rows, PROFORMA_LIST_STATUS_FILTERS, "proforma"),
    [rows]
  );

  const filteredRows = useMemo(
    () => filterBillingListRows(rows, debouncedQuery, statusFilter, "proforma"),
    [rows, debouncedQuery, statusFilter]
  );

  const filtersActive = billingListFiltersActive(debouncedQuery, statusFilter);

  const clearFilters = () => {
    clearQuery();
    setStatusFilter("ALL");
    replaceListUrl({ q: "", status: "ALL" });
  };

  return (
    <div className="overflow-hidden rounded-xl bg-white/40 shadow-[0_4px_20px_rgba(11,43,38,0.06)]">
      <BillingListFilterBar
        searchPlaceholder="Search number, client, or quote…"
        query={query}
        onQueryChange={setQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={(value) => {
          setStatusFilter(value);
          replaceListUrl({ status: value });
        }}
        statusFilterKeys={PROFORMA_LIST_STATUS_FILTERS}
        statusCounts={statusCounts}
        onClearFilters={clearFilters}
        clearFiltersVisible={billingListToolbarClearFiltersVisible(
          filtersActive,
          filteredRows.length
        )}
        listKind="proforma"
        rowCountSummary={billingListRowCountSummary(
          filteredRows.length,
          rows.length,
          "proforma"
        )}
      />
      <table className="w-full text-left text-sm">
        <thead className="bg-dark-secondary/5 text-mid-green">
          <tr>
            <th className="px-4 py-3 font-medium">Number</th>
            <th className="px-4 py-3 font-medium">Party</th>
            <th className="px-4 py-3 font-medium">Status</th>
            <th className="px-4 py-3 font-medium">Quote</th>
            <th className="px-4 py-3 font-medium">Date</th>
            <th className="px-4 py-3 font-medium text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-10 text-center text-mid-green">
                No proformas yet.
              </td>
            </tr>
          ) : filteredRows.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-10 text-center text-mid-green">
                <p>No matching proformas</p>
                {filtersActive ? (
                  <button
                    type="button"
                    className="mt-2 text-sm font-medium text-mid-green hover:underline"
                    onClick={clearFilters}
                  >
                    Clear filters
                  </button>
                ) : null}
              </td>
            </tr>
          ) : (
            filteredRows.map((p, i) => {
              const href = `/proformas/${p.id}`;
              return (
                <tr
                  key={p.id}
                  role="link"
                  tabIndex={0}
                  aria-label={`Open proforma ${p.number}`}
                  onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest("a,button,input,select,textarea,label")) return;
                    router.push(href);
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    const target = e.target as HTMLElement;
                    if (target.closest("a,button,input,select,textarea,label")) return;
                    router.push(href);
                  }}
                  className={`cursor-pointer hover:bg-mid-green/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-mid-green/60 ${
                    i % 2 === 1 ? "bg-light-green/10" : undefined
                  }`}
                >
                  <td className="px-4 py-3">
                    <Link
                      href={href}
                      onClick={(e) => e.stopPropagation()}
                      className="font-medium hover:text-mid-green"
                    >
                      {p.number}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{p.partyName}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.displayStatus} />
                  </td>
                  <td className="px-4 py-3 text-mid-green">
                    {p.quoteId && p.quoteNumber ? (
                      <Link
                        href={`/quotes/${p.quoteId}`}
                        onClick={(e) => e.stopPropagation()}
                        className="underline hover:text-dark-primary"
                      >
                        {p.quoteNumber}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-mid-green">
                    {format(p.issueDate, "dd MMM yyyy")}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Money value={p.total} />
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