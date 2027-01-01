import Link from "next/link";
import { notFound } from "next/navigation";
import { ensureRequestDbTarget, getCachedServerSession } from "@/lib/auth-session";
import { getAccessScope } from "@/lib/access/scope";
import { proformaScopeWhere } from "@/lib/access/where";
import { prisma } from "@/lib/prisma";
import { Money, StatusBadge } from "@/components/ui";
import { decimalToNumber } from "@/lib/quotes";
import { invoicePartyDisplayName } from "@/lib/invoice-display";
import { format } from "date-fns";
import { ProformaActions } from "@/components/proforma-actions";
import {
  pickPrimaryLinkedInvoice,
  proformaLineGstAmount,
} from "@/lib/accounting/proforma-detail";

type Props = { params: Promise<{ id: string }> };

export default async function ProformaDetailPage({ params }: Props) {
  await ensureRequestDbTarget();
  const session = await getCachedServerSession();
  const scope = await getAccessScope(session);
  const { id } = await params;
  const proforma = await prisma.proformaInvoice.findFirst({
    where: { id, ...(scope ? proformaScopeWhere(scope) : { id: "__none__" }) },
    include: {
      party: true,
      quote: true,
      lines: { orderBy: { lineNumber: "asc" } },
      invoices: {
        where: { status: { notIn: ["VOID", "CANCELLED"] } },
        select: { id: true, number: true, status: true, createdAt: true },
      },
    },
  });
  if (!proforma) notFound();

  const clientName = invoicePartyDisplayName(proforma.party, proforma.quote);
  const primaryTaxInvoice = pickPrimaryLinkedInvoice(proforma.invoices);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/proformas" className="text-sm text-mid-green hover:underline">
            ← Proformas
          </Link>
          <h1 className="mt-2 text-2xl font-semibold">{proforma.number}</h1>
          <p className="mt-1 text-sm text-mid-green">
            {clientName} · {format(proforma.issueDate, "dd MMM yyyy")}
            {proforma.quote ? (
              <>
                {" · "}
                <Link
                  href={`/quotes/${proforma.quote.id}`}
                  className="hover:underline"
                >
                  Quote {proforma.quote.quoteNumber}
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <StatusBadge status={proforma.status} />
      </div>

      <ProformaActions
        id={proforma.id}
        proformaNumber={proforma.number}
        status={proforma.status}
        amountPaid={decimalToNumber(proforma.amountPaid)}
        total={decimalToNumber(proforma.total)}
        partyId={proforma.partyId}
        partyName={clientName}
        partyGstin={proforma.party.gstin}
        existingTaxInvoice={
          primaryTaxInvoice
            ? { id: primaryTaxInvoice.id, number: primaryTaxInvoice.number }
            : null
        }
      />

      <div className="overflow-x-auto rounded-xl bg-white/40">
        <table className="w-full min-w-[40rem] table-fixed text-left text-sm">
          <colgroup>
            <col className="w-auto" />
            <col className="w-16" />
            <col className="w-24" />
            <col className="w-24" />
            <col className="w-28" />
            <col className="w-28" />
          </colgroup>
          <thead className="bg-dark-secondary/5 text-mid-green">
            <tr>
              <th className="px-3 py-3 text-left font-medium">Description</th>
              <th className="whitespace-nowrap px-2 py-3 text-right font-medium tabular-nums">
                Qty
              </th>
              <th className="whitespace-nowrap px-2 py-3 text-right font-medium tabular-nums">
                Rate
              </th>
              <th className="whitespace-nowrap px-2 py-3 text-right font-medium tabular-nums">
                Taxable
              </th>
              <th className="whitespace-nowrap px-2 py-3 text-right font-medium tabular-nums">
                GST
              </th>
              <th className="whitespace-nowrap px-2 py-3 text-right font-medium tabular-nums">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {proforma.lines.map((l) => {
              const taxRate = decimalToNumber(l.taxRate);
              const gst = proformaLineGstAmount({
                cgstAmount: decimalToNumber(l.cgstAmount),
                sgstAmount: decimalToNumber(l.sgstAmount),
                igstAmount: decimalToNumber(l.igstAmount),
                cessAmount: decimalToNumber(l.cessAmount),
              });
              return (
                <tr key={l.id} className="border-t border-light-green/20">
                  <td className="px-3 py-2 align-top break-words">{l.description}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right align-top tabular-nums">
                    {decimalToNumber(l.quantity)}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right align-top tabular-nums">
                    <Money value={decimalToNumber(l.unitPrice)} />
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right align-top tabular-nums">
                    <Money value={decimalToNumber(l.taxableValue)} />
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right align-top tabular-nums">
                    <Money value={gst} />
                    {taxRate > 0 ? (
                      <span className="ml-1 text-xs text-mid-green">({taxRate}%)</span>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right align-top tabular-nums">
                    <Money value={decimalToNumber(l.lineTotal)} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl bg-white/40 p-4 text-sm space-y-1">
        <div className="flex justify-between text-mid-green">
          <span>Subtotal</span>
          <Money value={decimalToNumber(proforma.subtotal)} />
        </div>
        <div className="flex justify-between text-mid-green">
          <span>GST</span>
          <Money value={decimalToNumber(proforma.taxAmount)} />
        </div>
        <div className="flex justify-between font-semibold">
          <span>Total</span>
          <Money value={decimalToNumber(proforma.total)} />
        </div>
        <div className="flex justify-between text-mid-green">
          <span>Amount paid</span>
          <Money value={decimalToNumber(proforma.amountPaid)} />
        </div>
        {proforma.invoices.length > 0 ? (
          <p className="mt-2 text-mid-green">
            Converted invoices:{" "}
            {proforma.invoices.map((inv, index) => (
              <span key={inv.id}>
                {index > 0 ? ", " : null}
                <Link href={`/invoices/${inv.id}`} className="underline">
                  {inv.number}
                </Link>
              </span>
            ))}
          </p>
        ) : null}
      </div>
    </div>
  );
}