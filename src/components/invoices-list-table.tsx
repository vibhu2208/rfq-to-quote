"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Money, StatusBadge } from "@/components/ui";
import { BillingListFilterBar } from "@/components/billing-list-filter-bar";
import {
  INVOICE_LIST_STATUS_FILTERS,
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

export type InvoiceListRow = {
  id: string;
  number: string;
  partyName: string;
  partyCode?: string | null;
  displayStatus: string;
  quoteNumber?: string | null;
  proformaNumber?: string | null;
  issueDate: Date | string;
  balanceDue: number;
  total: number;
};

export function InvoicesListTable({ rows }: { rows: InvoiceListRow[] }) {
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
      INVOICE_LIST_STATUS_FILTERS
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
      (params) => parseBillingListUrlState(params, INVOICE_LIST_STATUS_FILTERS),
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
      !billingListStatusUrlNeedsNormalize(rawStatus, INVOICE_LIST_STATUS_FILTERS)
    ) {
      return;
    }
    const params = new URLSearchParams(searchParams.toString());
    patchBillingListStatusParam(
      params,
      parseBillingListStatusParam(rawStatus, INVOICE_LIST_STATUS_FILTERS)
    );
    noteListUrlWrite(params);
    router.replace(billingListUrlPath("/invoices", params));
  }, [router, searchParams, noteListUrlWrite]);

  const replaceListUrl = useBillingListUrlCommit({
    pathname: "/invoices",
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
    () => billingListStatusCounts(rows, INVOICE_LIST_STATUS_FILTERS, "invoice"),
    [rows]
  );

  const filteredRows = useMemo(
    () => filterBillingListRows(rows, debouncedQuery, statusFilter, "invoice"),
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
        searchPlaceholder="Search number, client, quote, or proforma…"
        query={query}
        onQueryChange={setQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={(value) => {
          setStatusFilter(value);
          replaceListUrl({ status: value });
        }}
        statusFilterKeys={INVOICE_LIST_STATUS_FILTERS}
        statusCounts={statusCounts}
        onClearFilters={clearFilters}
        clearFiltersVisible={billingListToolbarClearFiltersVisible(
          filtersActive,
          filteredRows.length
        )}
        listKind="invoice"
        rowCountSummary={billingListRowCountSummary(
          filteredRows.length,
          rows.length,
          "invoice"
        )}
      />
      <table className="w-full text-left text-sm">
        <thead className="bg-dark-secondary/5 text-mid-green">
          <tr>
            <th className="px-4 py-3 font-medium">Number</th>
            <th className="px-4 py-3 font-medium">Party</th>
            <th className="px-4 py-3 font-medium">Status</th>
            <th className="px-4 py-3 font-medium">Date</th>
            <th className="px-4 py-3 font-medium text-right">Balance</th>
            <th className="px-4 py-3 font-medium text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-10 text-center text-mid-green">
                No invoices yet. Convert an accepted quote or proforma.
              </td>
            </tr>
          ) : filteredRows.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-10 text-center text-mid-green">
                <p>No matching invoices</p>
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
            filteredRows.map((inv, i) => (
              <tr key={inv.id} className={i % 2 === 1 ? "bg-light-green/10" : undefined}>
                <td className="px-4 py-3">
                  <Link href={`/invoices/${inv.id}`} className="font-medium hover:text-mid-green">
                    {inv.number}
                  </Link>
                </td>
                <td className="px-4 py-3">{inv.partyName}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={inv.displayStatus} />
                </td>
                <td className="px-4 py-3 text-mid-green">
                  {format(inv.issueDate, "dd MMM yyyy")}
                </td>
                <td className="px-4 py-3 text-right">
                  <Money value={inv.balanceDue} />
                </td>
                <td className="px-4 py-3 text-right">
                  <Money value={inv.total} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}