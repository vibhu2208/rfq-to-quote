import Link from "next/link";
import { notFound } from "next/navigation";
import { ensureRequestDbTarget, getCachedServerSession } from "@/lib/auth-session";
import { getAccessScope } from "@/lib/access/scope";
import { invoiceScopeWhere } from "@/lib/access/where";
import { prisma } from "@/lib/prisma";
import { Money, StatusBadge } from "@/components/ui";
import { decimalToNumber } from "@/lib/quotes";
import { invoicePartyDisplayName, resolveInvoiceLineHsn } from "@/lib/invoice-display";
import { format } from "date-fns";
import { InvoiceActions } from "@/components/invoice-actions";
import {
  ISSUED_TAX_INVOICE_STATUSES,
} from "@/lib/accounting/proforma-detail";
import { resolveInvoiceLedgerDisplay } from "@/lib/accounting/invoice-ledger-balance";
import {
  buildInvoicePaymentHistoryWithProforma,
  invoiceGrandTotalInWords,
  invoicePaymentHistoryEmptyNote,
  invoiceTaxTotalRows,
  resolveInvoiceBuyerDisplay,
  showInvoicePaymentHistorySection,
  sumInvoiceLineGstTotals,
} from "@/lib/invoice-detail-display";

type Props = { params: Promise<{ id: string }> };

export default async function InvoiceDetailPage({ params }: Props) {
  await ensureRequestDbTarget();
  const session = await getCachedServerSession();
  const scope = await getAccessScope(session);
  const { id } = await params;
  const invoice = await prisma.invoice.findFirst({
    where: { id, ...(scope ? invoiceScopeWhere(scope) : { id: "__none__" }) },
    include: {
      party: true,
      lines: { include: { product: true }, orderBy: { lineNumber: "asc" } },
      proformaInvoice: { include: { quote: true } },
      paymentAllocations: { include: { payment: true } },
    },
  });
  if (!invoice) notFound();

  const issuedSiblingInvoice = invoice.proformaInvoiceId
    ? await prisma.invoice.findFirst({
        where: {
          proformaInvoiceId: invoice.proformaInvoiceId,
          id: { not: invoice.id },
          status: { in: [...ISSUED_TAX_INVOICE_STATUSES] },
        },
        select: { id: true, number: true },
      })
    : null;

  const ledger = resolveInvoiceLedgerDisplay(invoice, invoice.proformaInvoice);

  const clientName = invoicePartyDisplayName(
    invoice.party,
    invoice.proformaInvoice?.quote
  );

  const buyer = resolveInvoiceBuyerDisplay(invoice);
  const gstTotals = sumInvoiceLineGstTotals(invoice.lines);
  const taxRows = invoiceTaxTotalRows(gstTotals, decimalToNumber(invoice.taxAmount));
  const paymentRows = buildInvoicePaymentHistoryWithProforma(
    invoice.paymentAllocations,
    {
      ledgerStatus: ledger.status,
      proforma: invoice.proformaInvoice
        ? {
            id: invoice.proformaInvoice.id,
            number: invoice.proformaInvoice.number,
            amountPaid: invoice.proformaInvoice.amountPaid,
            updatedAt: invoice.proformaInvoice.updatedAt,
          }
        : null,
    }
  );
  const paymentEmptyNote = invoicePaymentHistoryEmptyNote(ledger.status);
  const showPayments = showInvoicePaymentHistorySection(ledger.status, paymentRows);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/invoices" className="text-sm text-mid-green hover:underline">
            ← Invoices
          </Link>
          <h1 className="mt-2 text-2xl font-semibold">{invoice.number}</h1>
          <p className="mt-1 text-sm text-mid-green">
            {clientName} · {format(invoice.issueDate, "dd MMM yyyy")} · Place of supply:{" "}
            {buyer.stateName} ({buyer.placeOfSupplyCode})
          </p>
          {buyer.gstin ? (
            <p className="mt-1 text-sm text-mid-green">
              Buyer GSTIN: <span className="font-mono text-dark-primary">{buyer.gstin}</span>
            </p>
          ) : null}
        </div>
        <StatusBadge status={ledger.status} />
      </div>

      <InvoiceActions
        invoiceId={invoice.id}
        invoiceNumber={invoice.number}
        status={invoice.status}
        ledgerStatus={ledger.status}
        partyId={invoice.partyId}
        partyName={clientName}
        partyGstin={invoice.party.gstin}
        headerBuyerGstin={buyer.gstin}
        issuedSiblingInvoice={issuedSiblingInvoice}
        proformaNumber={invoice.proformaInvoice?.number ?? null}
      />

      <div className="overflow-x-auto rounded-xl bg-white/40 shadow-[0_4px_20px_rgba(11,43,38,0.06)]">
        <table className="w-full min-w-[48rem] table-fixed text-left text-sm">
          <thead className="bg-dark-secondary/5 text-mid-green">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3">HSN</th>
              <th className="px-4 py-3 text-right">Qty</th>
              <th className="px-4 py-3 text-right">Rate</th>
              <th className="px-4 py-3 text-right">Taxable</th>
              <th className="px-4 py-3 text-right">Tax</th>
              <th className="px-4 py-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((l) => (
              <tr key={l.id} className="border-t border-light-green/20">
                <td className="px-4 py-2">{l.lineNumber}</td>
                <td className="px-4 py-2">{l.description}</td>
                <td className="px-4 py-2">
                  {resolveInvoiceLineHsn(l) || "—"}
                </td>
                <td className="px-4 py-2 text-right">{decimalToNumber(l.quantity)}</td>
                <td className="px-4 py-2 text-right">
                  <Money value={decimalToNumber(l.unitPrice)} />
                </td>
                <td className="px-4 py-2 text-right">
                  <Money value={decimalToNumber(l.taxableValue)} />
                </td>
                <td className="px-4 py-2 text-right">
                  <Money
                    value={
                      decimalToNumber(l.cgstAmount) +
                      decimalToNumber(l.sgstAmount) +
                      decimalToNumber(l.igstAmount)
                    }
                  />
                </td>
                <td className="px-4 py-2 text-right">
                  <Money value={decimalToNumber(l.lineTotal)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 text-sm lg:grid-cols-2">
        <div className="rounded-xl bg-white/40 p-4">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <Money value={decimalToNumber(invoice.subtotal)} />
          </div>
          {taxRows.map((row) => (
            <div key={row.label} className="mt-1 flex justify-between">
              <span>{row.label}</span>
              <Money value={row.amount} />
            </div>
          ))}
          {decimalToNumber(invoice.roundOff) !== 0 ? (
            <div className="mt-1 flex justify-between text-mid-green">
              <span>Round off</span>
              <Money value={decimalToNumber(invoice.roundOff)} />
            </div>
          ) : null}
          <div className="mt-1 flex justify-between font-semibold">
            <span>Total</span>
            <Money value={decimalToNumber(invoice.total)} />
          </div>
          <p className="mt-2 text-xs text-mid-green">
            {invoiceGrandTotalInWords(decimalToNumber(invoice.total))}
          </p>
          <div className="mt-2 flex justify-between text-mid-green">
            <span>Balance due</span>
            <Money value={ledger.balanceDue} />
          </div>
        </div>
        <div className="space-y-4">
          {invoice.proformaInvoice ? (
            <div className="rounded-xl bg-white/40 p-4 text-mid-green">
              From proforma{" "}
              <Link className="underline" href={`/proformas/${invoice.proformaInvoice.id}`}>
                {invoice.proformaInvoice.number}
              </Link>
            </div>
          ) : null}
          {showPayments ? (
            <div className="rounded-xl bg-white/40 p-4">
              <h2 className="text-sm font-semibold text-dark-primary">Payment history</h2>
              {paymentRows.length === 0 ? (
                paymentEmptyNote ? (
                  <p className="mt-2 text-xs text-mid-green">{paymentEmptyNote}</p>
                ) : null
              ) : (
                <ul className="mt-3 space-y-2">
                  {paymentRows.map((row) => (
                    <li
                      key={row.id}
                      className="flex flex-wrap items-baseline justify-between gap-2 border-t border-light-green/20 pt-2 first:border-t-0 first:pt-0"
                    >
                      <span className="text-sm">
                        <span className="font-medium text-dark-primary">
                          {format(row.date, "dd MMM yyyy")}
                        </span>
                        <span className="text-mid-green"> · {row.method}</span>
                        {row.reference ? (
                          <span className="text-mid-green"> · Ref {row.reference}</span>
                        ) : null}
                      </span>
                      <Money value={row.amount} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}