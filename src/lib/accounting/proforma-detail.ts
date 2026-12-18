import { round2 } from "@/lib/accounting/money";

const TERMINAL_INVOICE_STATUSES = new Set(["CANCELLED", "VOID"]);

/** Non-draft tax invoice states that block issuing another invoice for the same proforma. */
export const ISSUED_TAX_INVOICE_STATUSES = ["ISSUED", "PARTIALLY_PAID", "PAID"] as const;

const ISSUED_TAX_INVOICE_STATUS_SET = new Set<string>(ISSUED_TAX_INVOICE_STATUSES);

export function findIssuedSiblingInvoice<T extends LinkedInvoiceRow>(
  invoices: readonly T[],
  excludeInvoiceId: string
): T | undefined {
  return invoices.find(
    (inv) => inv.id !== excludeInvoiceId && ISSUED_TAX_INVOICE_STATUS_SET.has(inv.status)
  );
}

/** Prefer Issued / Paid linked invoices over Draft for proforma detail links. */
const INVOICE_STATUS_RANK: Record<string, number> = {
  DRAFT: 0,
  ISSUED: 1,
  PARTIALLY_PAID: 2,
  PAID: 3,
};

export type LinkedInvoiceRow = {
  id: string;
  number: string;
  status: string;
  createdAt: Date | string;
};

export function pickPrimaryLinkedInvoice<T extends LinkedInvoiceRow>(
  invoices: readonly T[]
): T | undefined {
  const active = invoices.filter((inv) => !TERMINAL_INVOICE_STATUSES.has(inv.status));
  if (active.length === 0) return undefined;

  return [...active].sort((a, b) => {
    const rankA = INVOICE_STATUS_RANK[a.status] ?? 0;
    const rankB = INVOICE_STATUS_RANK[b.status] ?? 0;
    if (rankB !== rankA) return rankB - rankA;

    const timeB = new Date(b.createdAt).getTime();
    const timeA = new Date(a.createdAt).getTime();
    if (timeB !== timeA) return timeB - timeA;

    return b.number.localeCompare(a.number, undefined, { numeric: true });
  })[0];
}

export function proformaRemainingBalance(total: number, amountPaid: number): number {
  return Math.max(0, round2(total - amountPaid));
}

export function isProformaFullyPaid(total: number, amountPaid: number): boolean {
  return proformaRemainingBalance(total, amountPaid) <= 0.01;
}

export function isProformaPaymentLocked(
  total: number,
  amountPaid: number,
  hasLinkedTaxInvoice: boolean
): boolean {
  return isProformaFullyPaid(total, amountPaid) || hasLinkedTaxInvoice;
}

export function proformaLineGstAmount(line: {
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  cessAmount: number;
}): number {
  return round2(
    line.cgstAmount + line.sgstAmount + line.igstAmount + line.cessAmount
  );
}

export function proformaPaymentStatusSummary(
  total: number,
  amountPaid: number,
  hasLinkedTaxInvoice: boolean
): string {
  if (hasLinkedTaxInvoice) {
    return "Payments are recorded on the linked tax invoice.";
  }
  if (isProformaFullyPaid(total, amountPaid)) {
    return `Paid in full (₹${amountPaid.toFixed(2)} of ₹${total.toFixed(2)})`;
  }
  return `Paid ₹${amountPaid.toFixed(2)} of ₹${total.toFixed(2)}`;
}