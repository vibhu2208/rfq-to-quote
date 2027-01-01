import { ensureRequestDbTarget, getCachedServerSession } from "@/lib/auth-session";
import { getAccessScope } from "@/lib/access/scope";
import { proformaScopeWhere } from "@/lib/access/where";
import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/quotes";
import { invoicePartyDisplayName } from "@/lib/invoice-display";
import { ProformasListTable } from "@/components/proformas-list-table";

export default async function ProformasPage() {
  await ensureRequestDbTarget();
  const session = await getCachedServerSession();
  const scope = await getAccessScope(session);
  const proformas = await prisma.proformaInvoice.findMany({
    where: scope ? proformaScopeWhere(scope) : { id: "__none__" },
    include: { party: true, quote: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const rows = proformas.map((p, i) => ({
    id: p.id,
    number: p.number,
    partyName: invoicePartyDisplayName(p.party, p.quote),
    partyCode: p.party.code || p.party.sourceClientId || null,
    partyGstin: p.party.gstin || null,
    status: p.status,
    displayStatus: p.status,
    quoteNumber: p.quote?.quoteNumber ?? null,
    quoteId: p.quote?.id ?? null,
    issueDate: p.issueDate,
    total: decimalToNumber(p.total),
    rowStripe: i % 2 === 1,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Proforma invoices</h1>
        <p className="mt-1 text-sm text-mid-green">
          Non-posting commercial documents — no GST liability, stock, or journal until converted
        </p>
      </div>
      <ProformasListTable rows={rows} />
    </div>
  );
}