import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Money, StatusBadge } from "@/components/ui";
import { decimalToNumber } from "@/lib/quotes";
import { partyDisplayName } from "@/lib/party-display-name";
import { format } from "date-fns";
import { ProformaActions } from "@/components/proforma-actions";
import { pickPrimaryLinkedInvoice } from "@/lib/accounting/proforma-detail";

type Props = { params: Promise<{ id: string }> };

export default async function ProformaDetailPage({ params }: Props) {
  const { id } = await params;
  const proforma = await prisma.proformaInvoice.findUnique({
    where: { id },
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

  const clientName = partyDisplayName(proforma.party);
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
            {proforma.quote ? ` · Quote ${proforma.quote.quoteNumber}` : ""}
          </p>
        </div>
        <StatusBadge status={proforma.status} />
      </div>

      <ProformaActions
        id={proforma.id}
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

      <div className="overflow-hidden rounded-xl bg-white/40">
        <table className="w-full text-left text-sm">
          <thead className="bg-dark-secondary/5 text-mid-green">
            <tr>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3 text-right">Qty</th>
              <th className="px-4 py-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {proforma.lines.map((l) => (
              <tr key={l.id} className="border-t border-light-green/20">
                <td className="px-4 py-2">{l.description}</td>
                <td className="px-4 py-2 text-right">{decimalToNumber(l.quantity)}</td>
                <td className="px-4 py-2 text-right">
                  <Money value={decimalToNumber(l.lineTotal)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl bg-white/40 p-4 text-sm space-y-1">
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
            <span className="inline-flex flex-wrap items-center gap-x-1">
              {proforma.invoices.map((inv, index) => (
                <span key={inv.id} className="inline-flex items-center">
                  {index > 0 ? <span aria-hidden="true">,</span> : null}
                  <Link href={`/invoices/${inv.id}`} className="underline">
                    {inv.number}
                  </Link>
                </span>
              ))}
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
