import { resolveInvoiceLedgerDisplay } from "@/lib/accounting/invoice-ledger-balance";
import { amountInWords, round2, toNumber } from "@/lib/accounting/money";
import { getStateName } from "@/lib/accounting/states";

type AddressLike = {
  line1?: string | null;
  line2?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  stateCode?: string | null;
  postalCode?: string | null;
};

export type InvoiceLineGstLike = {
  cgstAmount?: unknown;
  sgstAmount?: unknown;
  igstAmount?: unknown;
};

export type InvoiceGstTotals = {
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
};

/** Sum per-component GST from invoice lines (matches PDF totals). */
export function sumInvoiceLineGstTotals(lines: readonly InvoiceLineGstLike[]): InvoiceGstTotals {
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;
  for (const line of lines) {
    cgstAmount += toNumber(line.cgstAmount);
    sgstAmount += toNumber(line.sgstAmount);
    igstAmount += toNumber(line.igstAmount);
  }
  return {
    cgstAmount: round2(cgstAmount),
    sgstAmount: round2(sgstAmount),
    igstAmount: round2(igstAmount),
  };
}

export type InvoiceTaxTotalRow = { label: string; amount: number };

/** CGST+SGST for intra-state, IGST for inter-state; avoids a single generic Tax row when split exists. */
export function invoiceTaxTotalRows(
  totals: InvoiceGstTotals,
  fallbackTaxAmount?: number
): InvoiceTaxTotalRow[] {
  const rows: InvoiceTaxTotalRow[] = [];
  if (totals.igstAmount > 0.009) {
    rows.push({ label: "IGST", amount: totals.igstAmount });
  } else {
    if (totals.cgstAmount > 0.009) {
      rows.push({ label: "CGST", amount: totals.cgstAmount });
    }
    if (totals.sgstAmount > 0.009) {
      rows.push({ label: "SGST", amount: totals.sgstAmount });
    }
  }
  if (rows.length === 0 && fallbackTaxAmount != null && fallbackTaxAmount > 0.009) {
    rows.push({ label: "Tax", amount: round2(fallbackTaxAmount) });
  }
  return rows;
}

export type InvoiceBuyerDisplay = {
  gstin: string | null;
  stateName: string;
  placeOfSupplyCode: string;
};

export function resolveInvoiceBuyerDisplay(input: {
  placeOfSupplyCode: string;
  party: {
    gstin?: string | null;
    tradeName?: string | null;
    legalName?: string;
    placeOfSupplyCode?: string | null;
  };
  billingSnapshot?: unknown;
  immutableSnapshot?: unknown;
}): InvoiceBuyerDisplay {
  const immutable = input.immutableSnapshot as Record<string, unknown> | null;
  const billing = input.billingSnapshot as Record<string, unknown> | null;
  const buyer =
    (immutable?.buyer as Record<string, unknown> | undefined) || billing || {};

  const buyerState =
    (typeof buyer.state === "string" && buyer.state) ||
    (buyer.address &&
    typeof buyer.address === "object" &&
    typeof (buyer.address as AddressLike).state === "string"
      ? ((buyer.address as AddressLike).state as string)
      : "") ||
    "";

  const placeOfSupplyCode =
    (typeof buyer.placeOfSupplyCode === "string" && buyer.placeOfSupplyCode) ||
    input.placeOfSupplyCode;

  const gstinRaw =
    (typeof buyer.gstin === "string" && buyer.gstin) || input.party.gstin || "";
  const gstin = gstinRaw.trim() || null;

  const stateName =
    getStateName(placeOfSupplyCode) ||
    buyerState.trim() ||
    getStateName(input.party.placeOfSupplyCode || "") ||
    placeOfSupplyCode;

  return { gstin, stateName, placeOfSupplyCode };
}

/** Party GSTIN line in invoice actions — skip when the detail header already shows buyer GSTIN. */
export function showInvoiceClientGstinInActions(input: {
  headerBuyerGstin: string | null | undefined;
  needsGstinGate: boolean;
  partyGstin: string | null | undefined;
}): boolean {
  if (input.needsGstinGate) return false;
  const party = (input.partyGstin || "").trim();
  if (!party) return false;
  const header = (input.headerBuyerGstin || "").trim();
  if (header && header === party) return false;
  return true;
}

export function invoiceGrandTotalInWords(total: number): string {
  return amountInWords(total, "Rupees");
}

export function formatPaymentMethodLabel(method: string): string {
  return method
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export type InvoicePaymentHistoryRow = {
  id: string;
  date: Date;
  amount: number;
  method: string;
  reference: string | null;
};

export function buildInvoicePaymentHistory(
  allocations: ReadonlyArray<{
    id: string;
    amount: unknown;
    reversedAt: Date | null;
    payment: {
      paymentDate: Date;
      method: string;
      reference: string | null;
    };
  }>
): InvoicePaymentHistoryRow[] {
  return allocations
    .filter((row) => !row.reversedAt)
    .map((row) => ({
      id: row.id,
      date: row.payment.paymentDate,
      amount: round2(toNumber(row.amount)),
      method: formatPaymentMethodLabel(row.payment.method),
      reference: row.payment.reference?.trim() || null,
    }))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}

/** Show proforma advance on paid invoices when no allocations were recorded on the tax invoice row. */
export function buildInvoicePaymentHistoryWithProforma(
  allocations: Parameters<typeof buildInvoicePaymentHistory>[0],
  input: {
    ledgerStatus: string;
    proforma?: {
      id: string;
      number: string;
      amountPaid?: unknown;
      updatedAt: Date;
    } | null;
  }
): InvoicePaymentHistoryRow[] {
  const rows = buildInvoicePaymentHistory(allocations);
  if (rows.length > 0) return rows;
  if (
    input.ledgerStatus !== "PAID" &&
    input.ledgerStatus !== "PARTIALLY_PAID"
  ) {
    return rows;
  }
  const paid = round2(toNumber(input.proforma?.amountPaid));
  if (!input.proforma || paid <= 0) return rows;
  return [
    {
      id: `proforma-${input.proforma.id}`,
      date: input.proforma.updatedAt,
      amount: paid,
      method: "Proforma advance",
      reference: input.proforma.number,
    },
  ];
}

export function showInvoicePaymentHistorySection(
  displayStatus: string,
  payments: readonly InvoicePaymentHistoryRow[]
): boolean {
  if (payments.length > 0) return true;
  return displayStatus === "PAID" || displayStatus === "PARTIALLY_PAID";
}

export function invoicePaymentHistoryEmptyNote(displayStatus: string): string | null {
  if (displayStatus !== "PAID" && displayStatus !== "PARTIALLY_PAID") return null;
  return "No individual payment records are stored on this invoice; balance was settled via proforma advance or legacy data.";
}

const TERMINAL_INVOICE_STATUSES = new Set(["CANCELLED", "VOID"]);

export function invoiceCancelActionBlocked(displayStatus: string): boolean {
  return (
    displayStatus === "PAID" ||
    displayStatus === "PARTIALLY_PAID" ||
    TERMINAL_INVOICE_STATUSES.has(displayStatus)
  );
}

export function invoiceCancelActionBlockTitle(displayStatus: string): string | undefined {
  if (displayStatus === "PAID") {
    return "Paid invoices cannot be cancelled. Issue a credit note if you need to reverse this sale.";
  }
  if (displayStatus === "PARTIALLY_PAID") {
    return "Partially paid invoices cannot be cancelled; issue a credit note instead.";
  }
  if (TERMINAL_INVOICE_STATUSES.has(displayStatus)) {
    return "This invoice is already cancelled or void.";
  }
  return undefined;
}

export function invoiceEinvoiceActionBlocked(displayStatus: string): boolean {
  return displayStatus === "PAID" || TERMINAL_INVOICE_STATUSES.has(displayStatus);
}

export function invoiceEinvoiceActionBlockTitle(displayStatus: string): string | undefined {
  if (displayStatus === "PAID") {
    return "E-invoice approval is not available after the tax invoice is fully paid.";
  }
  if (TERMINAL_INVOICE_STATUSES.has(displayStatus)) {
    return "E-invoice is not available for cancelled or void invoices.";
  }
  return undefined;
}

/** Read-time status label when a linked tax invoice is ledger-paid but the quote row was not updated. */
export function quoteHeaderDisplayStatus(
  storedStatus: string,
  proformaInvoices: ReadonlyArray<{
    amountPaid?: unknown;
    invoices: ReadonlyArray<{
      status: string;
      total: unknown;
      balanceDue: unknown;
      proformaInvoiceId?: string | null;
    }>;
  }>
): string {
  if (storedStatus === "PAYMENT_RECEIVED" || storedStatus === "CLOSED") {
    return storedStatus;
  }
  for (const proforma of proformaInvoices) {
    for (const invoice of proforma.invoices) {
      const ledger = resolveInvoiceLedgerDisplay(
        {
          ...invoice,
          proformaInvoiceId: invoice.proformaInvoiceId ?? "linked",
        },
        proforma
      );
      if (ledger.status === "PAID") {
        return "PAYMENT_RECEIVED";
      }
    }
  }
  return storedStatus;
}

export function quoteCreateProformaBlocked(input: {
  proformaInvoices: ReadonlyArray<{
    amountPaid?: unknown;
    invoices: ReadonlyArray<{
      status: string;
      total: unknown;
      balanceDue: unknown;
      proformaInvoiceId?: string | null;
    }>;
  }>;
}): { blocked: boolean; title?: string } {
  for (const proforma of input.proformaInvoices) {
    for (const invoice of proforma.invoices) {
      const ledger = resolveInvoiceLedgerDisplay(
        {
          ...invoice,
          proformaInvoiceId: invoice.proformaInvoiceId ?? "linked",
        },
        proforma
      );
      if (ledger.status === "PAID") {
        return {
          blocked: true,
          title:
            "This quote already has a paid tax invoice. Create proforma is not available.",
        };
      }
    }
  }
  return { blocked: false };
}