import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findPartyForScope, notFoundJson } from "@/lib/access/guards";
import {
  andWhere,
  invoiceScopeWhere,
  leadScopeWhere,
  partyScopeWhere,
  quoteScopeWhere,
} from "@/lib/access/where";
import { withServerTiming } from "@/lib/server-timing";
import { decimalToNumber } from "@/lib/quotes";
import { CLIENT_BOOKS_BALANCE_NOTE } from "@/lib/client-related";
import {
  resolveInvoiceLedgerDisplay,
  sumOutstandingInvoiceBalances,
} from "@/lib/accounting/invoice-ledger-balance";
import {
  buildPartyLeadWhere,
  buildPartyQuoteWhere,
} from "@/lib/party-related-query";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const t0 = performance.now();
  const { id } = await params;
  if (!(await findPartyForScope(id, scope))) return notFoundJson();
  const party = await prisma.party.findFirst({
    where: { id, ...partyScopeWhere(scope) },
    select: {
      id: true,
      legalName: true,
      tradeName: true,
      gstin: true,
      gstinLegalName: true,
      email: true,
      openingBalance: true,
      openingDrCr: true,
    },
  });
  if (!party) {
    return notFoundJson();
  }

  const quoteWhere = andWhere(buildPartyQuoteWhere(party), quoteScopeWhere(scope));
  const leadWhere = andWhere(buildPartyLeadWhere(party), leadScopeWhere(scope));
  const invoiceWhere = andWhere({ partyId: party.id }, invoiceScopeWhere(scope));

  const [quotes, quoteCount, leads, leadCount, invoiceRows, invoiceCount] =
    await Promise.all([
      prisma.quote.findMany({
        where: quoteWhere,
        orderBy: { updatedAt: "desc" },
        take: 15,
        select: {
          id: true,
          quoteNumber: true,
          quoteName: true,
          status: true,
          grandTotal: true,
          updatedAt: true,
          buyerCompany: true,
        },
      }),
      prisma.quote.count({ where: quoteWhere }),
      prisma.rfq.findMany({
        where: leadWhere,
        orderBy: { updatedAt: "desc" },
        take: 15,
        select: {
          id: true,
          leadNumber: true,
          customerCompany: true,
          customerName: true,
          leadStage: true,
          status: true,
          updatedAt: true,
        },
      }),
      prisma.rfq.count({ where: leadWhere }),
      prisma.invoice.findMany({
        where: invoiceWhere,
        orderBy: { issueDate: "desc" },
        take: 10,
        select: {
          id: true,
          number: true,
          status: true,
          issueDate: true,
          total: true,
          balanceDue: true,
          proformaInvoiceId: true,
          proformaInvoice: { select: { amountPaid: true } },
        },
      }),
      prisma.invoice.count({ where: invoiceWhere }),
    ]);

  const unpaidInvoices = await prisma.invoice.findMany({
    where: andWhere(
      {
        partyId: party.id,
        status: { in: ["ISSUED", "PARTIALLY_PAID"] },
      },
      invoiceScopeWhere(scope)
    ),
    select: {
      total: true,
      balanceDue: true,
      status: true,
      proformaInvoiceId: true,
      proformaInvoice: { select: { amountPaid: true } },
    },
  });

  const outstandingDue = sumOutstandingInvoiceBalances(
    unpaidInvoices.map((invoice) =>
      resolveInvoiceLedgerDisplay(invoice, invoice.proformaInvoice)
    )
  );

  const totalMs = performance.now() - t0;
  return withServerTiming(
    {
    quotes: quotes.map((quote) => ({
      id: quote.id,
      quoteNumber: quote.quoteNumber,
      quoteName: quote.quoteName,
      status: quote.status,
      buyerCompany: quote.buyerCompany,
      grandTotal: decimalToNumber(quote.grandTotal),
      updatedAt: quote.updatedAt.toISOString(),
    })),
    quoteCount,
    leads: leads.map((lead) => ({
      id: lead.id,
      leadNumber: lead.leadNumber,
      customerCompany: lead.customerCompany,
      customerName: lead.customerName,
      leadStage: lead.leadStage,
      status: lead.status,
      updatedAt: lead.updatedAt.toISOString(),
    })),
    leadCount,
    invoices: invoiceRows.map((invoice) => {
      const ledger = resolveInvoiceLedgerDisplay(invoice, invoice.proformaInvoice);
      return {
        id: invoice.id,
        number: invoice.number,
        status: ledger.status,
        issueDate: invoice.issueDate.toISOString(),
        total: decimalToNumber(invoice.total),
        balanceDue: ledger.balanceDue,
      };
    }),
    invoiceCount,
    outstandingDue,
    openingBalance: decimalToNumber(party.openingBalance),
    openingDrCr: party.openingDrCr,
    booksNote: CLIENT_BOOKS_BALANCE_NOTE,
  },
    { total: totalMs, queries: 9 }
  );
}
