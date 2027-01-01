import { formatLedgerStatusLabel } from "@/lib/ledger-status-label";

export const PROFORMA_LIST_STATUS_FILTERS = ["DRAFT", "ISSUED", "CANCELLED"] as const;
export const INVOICE_LIST_STATUS_FILTERS = ["DRAFT", "ISSUED", "PAID", "CANCELLED"] as const;

export type BillingListStatusFilter = "ALL" | string;

export type BillingListSearchableRow = {
  number: string;
  partyName: string;
  partyCode?: string | null;
  partyGstin?: string | null;
  quoteNumber?: string | null;
  proformaNumber?: string | null;
  displayStatus: string;
};

/** Normalize enum / ledger status for filter keys and badge styling. */
export function normalizeBillingListStatusKey(status: string | null | undefined): string {
  return String(status ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_");
}

export function billingListStatusLabel(
  statusKey: string,
  kind?: "proforma" | "invoice"
): string {
  const key = normalizeBillingListStatusKey(statusKey);
  if (kind === "invoice" && key === "ISSUED") return "Issued (unpaid)";
  return formatLedgerStatusLabel(key);
}

function invoiceStatusMatchesFilter(displayStatusKey: string, filterKey: string): boolean {
  if (filterKey === "ISSUED") {
    return displayStatusKey === "ISSUED" || displayStatusKey === "PARTIALLY_PAID";
  }
  if (filterKey === "CANCELLED") {
    return displayStatusKey === "CANCELLED" || displayStatusKey === "VOID";
  }
  return displayStatusKey === filterKey;
}

export function billingListStatusMatchesFilter(
  displayStatus: string,
  filter: BillingListStatusFilter,
  kind: "proforma" | "invoice"
): boolean {
  if (!filter || filter === "ALL") return true;
  const key = normalizeBillingListStatusKey(displayStatus);
  const filterKey = normalizeBillingListStatusKey(filter);
  if (kind === "invoice") {
    return invoiceStatusMatchesFilter(key, filterKey);
  }
  if (filterKey === "CANCELLED") {
    return key === "CANCELLED" || key === "VOID";
  }
  return key === filterKey;
}

export function billingListSearchHaystack(row: BillingListSearchableRow): string {
  return [
    row.number,
    row.partyName,
    row.partyCode,
    row.partyGstin,
    row.quoteNumber,
    row.proformaNumber,
  ]
    .map((part) => String(part ?? "").trim())
    .filter(Boolean)
    .join("\n")
    .toLowerCase();
}

export function billingListMatchesSearch(
  row: BillingListSearchableRow,
  query: string
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return billingListSearchHaystack(row).includes(q);
}

export function filterBillingListRows<T extends BillingListSearchableRow>(
  rows: T[],
  query: string,
  statusFilter: BillingListStatusFilter,
  kind: "proforma" | "invoice"
): T[] {
  return rows.filter(
    (row) =>
      billingListMatchesSearch(row, query) &&
      billingListStatusMatchesFilter(row.displayStatus, statusFilter, kind)
  );
}

export function billingListStatusCounts(
  rows: BillingListSearchableRow[],
  filterKeys: readonly string[],
  kind: "proforma" | "invoice"
): Record<string, number> {
  const counts: Record<string, number> = { ALL: rows.length };
  for (const key of filterKeys) {
    counts[key] = rows.filter((row) =>
      billingListStatusMatchesFilter(row.displayStatus, key, kind)
    ).length;
  }
  return counts;
}

export function billingListFiltersActive(
  query: string,
  statusFilter: BillingListStatusFilter
): boolean {
  return Boolean(query.trim()) || (statusFilter !== "ALL" && Boolean(statusFilter));
}

/** Toolbar "Clear filters" — hide when the empty-state button is shown (0 matches). */
export function billingListToolbarClearFiltersVisible(
  filtersActive: boolean,
  filteredCount: number
): boolean {
  return filtersActive && filteredCount > 0;
}

/** List header/footer when rows are loaded (filtered count vs total in memory). */
export function billingListRowCountSummary(
  shown: number,
  total: number,
  kind: "proforma" | "invoice"
): string | null {
  if (total === 0) return null;
  const noun = kind === "proforma" ? "proformas" : "invoices";
  return `Showing ${shown} of ${total} ${noun}`;
}