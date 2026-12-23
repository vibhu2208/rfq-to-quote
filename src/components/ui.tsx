import { formatMoney } from "@/lib/accounting/money";
import { formatLedgerStatusLabel } from "@/lib/ledger-status-label";

const statusStyles: Record<string, string> = {
  DRAFT: "bg-slate-600 text-white",
  SENT: "bg-emerald-600 text-white",
  VIEWED: "bg-mid-green/30 text-dark-secondary",
  UNDER_NEGOTIATION: "bg-amber-500 text-white",
  REVISED: "bg-light-green/40 text-dark-primary",
  ACCEPTED: "bg-mid-green text-background",
  REJECTED: "bg-dark-primary/15 text-dark-primary",
  INVOICE_GENERATED: "bg-dark-secondary/20 text-dark-secondary",
  PAYMENT_PENDING: "bg-light-green/50 text-dark-primary",
  PAYMENT_RECEIVED: "bg-mid-green/40 text-dark-primary",
  DELIVERED: "bg-mid-green/50 text-dark-primary",
  CLOSED: "bg-dark-primary/20 text-dark-primary",
  // Invoice / proforma
  ISSUED: "bg-mid-green text-background",
  PARTIALLY_PAID: "bg-light-green/50 text-dark-primary",
  PAID: "bg-mid-green/40 text-dark-primary",
  CANCELLED: "bg-dark-primary/15 text-dark-primary",
  VOID: "bg-dark-primary/20 text-dark-primary",
  // RFQ statuses
  NEW: "bg-light-green/25 text-dark-primary",
  NEEDS_REVIEW: "bg-dark-primary/15 text-dark-primary",
  PARSED: "bg-mid-green/25 text-mid-green",
  QUOTED: "bg-mid-green text-background",
  // GST / stock
  PREPARED: "bg-mid-green/25 text-mid-green",
  FILED: "bg-mid-green text-background",
  MATCHED: "bg-mid-green/40 text-dark-primary",
  UNMATCHED: "bg-dark-primary/15 text-dark-primary",
  MISMATCH: "bg-dark-primary/20 text-dark-primary",
};

export function StatusBadge({
  status,
  label: labelOverride,
}: {
  status: string;
  label?: string;
}) {
  const raw = String(status ?? "").trim();
  const styleKey = raw.toUpperCase().replace(/\s+/g, "_");
  const label = labelOverride?.trim() || formatLedgerStatusLabel(raw);
  return (
    <span
      className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold ${
        statusStyles[styleKey] || statusStyles[raw] || "bg-light-green/20 text-dark-primary"
      }`}
    >
      {label}
    </span>
  );
}

export function Money({ value }: { value: number | string }) {
  return <span className="tabular-nums">{formatMoney(value)}</span>;
}
