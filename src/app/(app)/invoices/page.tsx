import { ensureRequestDbTarget, getCachedServerSession } from "@/lib/auth-session";
import { getAccessScope } from "@/lib/access/scope";
import { invoiceScopeWhere } from "@/lib/access/where";
import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/quotes";
import { invoicePartyDisplayName } from "@/lib/invoice-display";
import { resolveInvoiceLedgerDisplay } from "@/lib/accounting/invoice-ledger-balance";
import { InvoicesListTable } from "@/components/invoices-list-table";

export default async function InvoicesPage() {
  await ensureRequestDbTarget();
  const session = await getCachedServerSession();
  const scope = await getAccessScope(session);
  const invoices = await prisma.invoice.findMany({
    where: scope ? invoiceScopeWhere(scope) : { id: "__none__" },
    include: {
      party: true,
      proformaInvoice: { include: { quote: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const rows = invoices.map((inv) => {
    const ledger = resolveInvoiceLedgerDisplay(inv, inv.proformaInvoice);
    const party = inv.party;
    return {
      id: inv.id,
      number: inv.number,
      partyName: invoicePartyDisplayName(party, inv.proformaInvoice?.quote),
      partyCode: party.code || party.sourceClientId || null,
      partyGstin: party.gstin || null,
      displayStatus: ledger.status,
      quoteNumber: inv.proformaInvoice?.quote?.quoteNumber ?? null,
      proformaNumber: inv.proformaInvoice?.number ?? null,
      issueDate: inv.issueDate,
      balanceDue: ledger.balanceDue,
      total: decimalToNumber(inv.total),
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Tax invoices</h1>
        <p className="mt-1 text-sm text-mid-green">
          Issued sales invoices with GST, inventory, and ledger posting
        </p>
      </div>

      <InvoicesListTable rows={rows} />
    </div>
  );
}