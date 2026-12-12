import { invoiceBalanceAfterProformaCredit } from "@/lib/accounting/proforma-invoice-credit";
import { round2, toNumber } from "@/lib/accounting/money";

type InvoiceStatus =
  | "DRAFT"
  | "ISSUED"
  | "PARTIALLY_PAID"
  | "PAID"
  | "CANCELLED"
  | "VOID";

export type InvoiceLedgerDisplay = {
  balanceDue: number;
  status: InvoiceStatus | string;
};

/** Balance and status for client ledger UI; respects proforma payments when invoice rows are stale. */
export function resolveInvoiceLedgerDisplay(
  invoice: {
    total: unknown;
    balanceDue: unknown;
    status: string;
    proformaInvoiceId?: string | null;
  },
  proforma?: { amountPaid?: unknown } | null
): InvoiceLedgerDisplay {
  const total = round2(toNumber(invoice.total));
  const storedDue = round2(toNumber(invoice.balanceDue));
  const status = invoice.status;

  if (status === "DRAFT") {
    return { balanceDue: storedDue, status };
  }

  if (status === "PAID" || status === "CANCELLED" || status === "VOID") {
    return {
      balanceDue: status === "PAID" ? 0 : storedDue,
      status,
    };
  }

  if (!invoice.proformaInvoiceId || !proforma) {
    return { balanceDue: storedDue, status };
  }

  const amountPaidOnProforma = round2(toNumber(proforma.amountPaid));
  const synced = invoiceBalanceAfterProformaCredit(
    total,
    amountPaidOnProforma,
    status as InvoiceStatus
  );

  const balanceDue = Math.min(storedDue, synced.balanceDue);
  const statusAdjusted =
    balanceDue <= 0.009
      ? "PAID"
      : synced.balanceDue < storedDue - 0.009
        ? synced.status
        : status;

  return { balanceDue: round2(balanceDue), status: statusAdjusted };
}

export function sumOutstandingInvoiceBalances(
  rows: Array<{ balanceDue: number; status: string }>
): number {
  let sum = 0;
  for (const row of rows) {
    if (row.status === "PAID" || row.status === "CANCELLED" || row.status === "VOID") {
      continue;
    }
    if (row.status !== "ISSUED" && row.status !== "PARTIALLY_PAID") {
      continue;
    }
    if (row.balanceDue <= 0.009) continue;
    sum += row.balanceDue;
  }
  return round2(sum);
}