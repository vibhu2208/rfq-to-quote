"use client";

import { Search } from "lucide-react";
import { billingListStatusLabel } from "@/lib/billing-list-filter";

type Props = {
  searchPlaceholder: string;
  query: string;
  onQueryChange: (value: string) => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  statusFilterKeys: readonly string[];
  statusCounts: Record<string, number>;
  onClearFilters: () => void;
  clearFiltersVisible: boolean;
  listKind?: "proforma" | "invoice";
  rowCountSummary?: string | null;
};

export function BillingListFilterBar({
  searchPlaceholder,
  query,
  onQueryChange,
  statusFilter,
  onStatusFilterChange,
  statusFilterKeys,
  statusCounts,
  onClearFilters,
  clearFiltersVisible,
  listKind,
  rowCountSummary,
}: Props) {
  const allSelected = !statusFilter || statusFilter === "ALL";

  return (
    <div className="flex flex-col gap-3 border-b border-light-green/20 bg-white/30 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <label className="relative block min-w-[260px] flex-1 sm:w-72 sm:max-w-none">
        <span className="sr-only">Search</span>
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mid-green"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label={
            listKind === "proforma"
              ? "Search proformas"
              : listKind === "invoice"
                ? "Search invoices"
                : undefined
          }
          className="w-full rounded-lg border border-dark-primary/10 bg-background py-2 pl-9 pr-3 text-sm text-dark-primary placeholder:text-mid-green/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-mid-green/50"
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Filter by status"
        >
          <StatusFilterPill
            selected={allSelected}
            label="All"
            count={statusCounts.ALL ?? 0}
            onClick={() => onStatusFilterChange("ALL")}
          />
          {statusFilterKeys.map((key) => (
            <StatusFilterPill
              key={key}
              selected={statusFilter === key}
              label={billingListStatusLabel(key, listKind)}
              count={statusCounts[key] ?? 0}
              onClick={() => onStatusFilterChange(statusFilter === key ? "ALL" : key)}
            />
          ))}
        </div>
        {clearFiltersVisible ? (
          <button
            type="button"
            className="text-xs font-medium text-mid-green hover:underline"
            onClick={onClearFilters}
          >
            Clear filters
          </button>
        ) : null}
      </div>
      {rowCountSummary ? (
        <p className="w-full text-xs text-mid-green sm:w-auto sm:shrink-0">
          {rowCountSummary}
        </p>
      ) : null}
    </div>
  );
}

function StatusFilterPill({
  label,
  count,
  selected,
  onClick,
}: {
  label: string;
  count: number;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
        selected
          ? "bg-dark-secondary text-background"
          : "bg-background text-dark-primary ring-1 ring-inset ring-dark-primary/10 hover:bg-light-green/15"
      }`}
    >
      {label}
      <span
        className={`tabular-nums ${selected ? "text-background/90" : "text-mid-green"}`}
      >
        {count}
      </span>
    </button>
  );
}