import type { AccessScope } from "@/lib/access/scope";
import { andWhere, quoteScopeWhere } from "@/lib/access/where";
import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/quotes";
import {
  clampQuoteListPage,
  quoteListFilterStatsKey,
  quoteListHasFilters,
  quoteListInvertedFilterMessage,
  quoteListOrderBy,
  quoteListWhere,
  type QuoteListFilters,
  QUOTE_LIST_PAGE_SIZE,
} from "@/lib/quote-list";
import {
  getQuoteListFilteredStats,
  getQuotesNeedsHelpCount,
  getQuotesScopeTotal,
} from "@/lib/quotes-list-stats";
import { quoteHeaderDisplayStatus } from "@/lib/invoice-detail-display";
import { quoteListDisplayGrandTotal } from "@/lib/quote-list-grand-total";

export type QuotesListPageRow = {
  id: string;
  quoteNumber: string;
  quoteName: string;
  remarks: string;
  status: string;
  displayStatus: string;
  source: string;
  lead: {
    id: string;
    leadNumber: string;
    customerCompany: string;
    customerName: string;
    subject: string;
  } | null;
  buyerCompany: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerAddress: string;
  buyerState: string;
  needsAssistance: boolean;
  lastReplyIntent: string | null;
  sentAt: string | null;
  issuedAt: string | null;
  updatedAt: string;
  grandTotal: number;
  ownerName?: string;
  createdAt: string;
  attachmentCount: number;
  lines: Array<{
    aliasName: string;
    description: string;
    qty: number;
    unitPrice: number;
    discountPercent: number;
  }>;
};

export type QuotesListPagePayload = {
  quotes: QuotesListPageRow[];
  filters: QuoteListFilters;
  total: number;
  scopeTotal: number;
  filteredTotal: number;
  fromRow: number;
  toRow: number;
  pageCount: number;
  page: number;
  needsHelpCount: number;
  filtered: boolean;
  filterWarning: string | null;
};

function mapQuoteRow(
  q: Awaited<ReturnType<typeof loadQuotesListPageUncached>>["quotesRaw"][number]
): QuotesListPageRow {
  return {
    id: q.id,
    quoteNumber: q.quoteNumber,
    quoteName: q.quoteName,
    remarks: q.remarks,
    status: q.status,
    displayStatus: quoteHeaderDisplayStatus(q.status, q.proformaInvoices),
    source: q.source,
    lead: q.rfq
      ? {
          id: q.rfq.id,
          leadNumber: q.rfq.leadNumber,
          customerCompany: q.rfq.customerCompany,
          customerName: q.rfq.customerName,
          subject: q.rfq.subject,
        }
      : null,
    buyerCompany: q.buyerCompany,
    buyerName: q.buyerName,
    buyerEmail: q.buyerEmail,
    buyerPhone: q.buyerPhone,
    buyerAddress: q.buyerAddress,
    buyerState: q.buyerState,
    needsAssistance: q.needsAssistance,
    lastReplyIntent: q.lastReplyIntent,
    sentAt: q.sentAt?.toISOString() ?? null,
    issuedAt: q.issuedAt?.toISOString() ?? null,
    createdAt: q.createdAt.toISOString(),
    updatedAt: q.updatedAt.toISOString(),
    grandTotal: quoteListDisplayGrandTotal({
      grandTotal: decimalToNumber(q.grandTotal),
      withGst: q.withGst,
      buyerState: q.buyerState,
      buyerGstin: q.buyerGstin,
      gstMode: (q.gstMode as "AUTO" | "CGST_SGST" | "IGST") || "AUTO",
      deliveryCharge: decimalToNumber(q.deliveryCharge),
      discountPercent: decimalToNumber(q.discountPercent),
      discountAmount: decimalToNumber(q.discountAmount),
      otherTaxAmount: decimalToNumber(q.otherTaxAmount),
      manualOverrides: q.manualOverrides,
      subtotal: decimalToNumber(q.subtotal),
      gstAmount: decimalToNumber(q.gstAmount),
      lineItems: q.lineItems.map((line) => ({
        qty: decimalToNumber(line.qty),
        unitPrice: decimalToNumber(line.unitPrice),
        taxRate: decimalToNumber(line.taxRate),
        discountPercent: decimalToNumber(line.discountPercent),
        taxInclusive: line.taxInclusive,
      })),
    }),
    ownerName: q.owner?.name || q.owner?.email || "",
    attachmentCount: q._count.attachments,
    lines: q.lineItems.map((line) => ({
      aliasName: line.aliasName,
      description: line.description,
      qty: decimalToNumber(line.qty),
      unitPrice: decimalToNumber(line.unitPrice),
      discountPercent: decimalToNumber(line.discountPercent),
    })),
  };
}

async function loadQuotesListPageUncached(
  scope: AccessScope,
  rawFilters: QuoteListFilters
) {
  const where = andWhere(quoteListWhere(rawFilters), quoteScopeWhere(scope));
  const statsKey = `${quoteListFilterStatsKey(rawFilters)}:${scope.userId}:${scope.canViewAllQuotes ? "all" : "own"}`;

  const scopeWhere = quoteScopeWhere(scope);
  const [{ total, filteredTotal: filteredTotalFromStats }, needsHelpCount, scopeTotal] =
    await Promise.all([
      getQuoteListFilteredStats(where, statsKey),
      getQuotesNeedsHelpCount(scopeWhere),
      getQuotesScopeTotal(scopeWhere),
    ]);

  const page = clampQuoteListPage(
    rawFilters.page,
    total,
    QUOTE_LIST_PAGE_SIZE
  );
  const skip = (page - 1) * QUOTE_LIST_PAGE_SIZE;

  const quotesRaw = await prisma.quote.findMany({
    where,
    orderBy: quoteListOrderBy(rawFilters),
    skip,
    take: QUOTE_LIST_PAGE_SIZE,
    select: {
      id: true,
      quoteNumber: true,
      quoteName: true,
      remarks: true,
      status: true,
      source: true,
      rfq: {
        select: {
          id: true,
          leadNumber: true,
          customerCompany: true,
          customerName: true,
          subject: true,
        },
      },
      buyerCompany: true,
      buyerName: true,
      buyerEmail: true,
      buyerPhone: true,
      buyerAddress: true,
      buyerState: true,
      needsAssistance: true,
      lastReplyIntent: true,
      sentAt: true,
      issuedAt: true,
      createdAt: true,
      updatedAt: true,
      grandTotal: true,
      withGst: true,
      buyerGstin: true,
      gstMode: true,
      deliveryCharge: true,
      discountPercent: true,
      discountAmount: true,
      otherTaxAmount: true,
      manualOverrides: true,
      subtotal: true,
      gstAmount: true,
      owner: { select: { id: true, name: true, email: true } },
      _count: { select: { attachments: true } },
      lineItems: {
        orderBy: { sortOrder: "asc" },
        select: {
          aliasName: true,
          description: true,
          qty: true,
          unitPrice: true,
          discountPercent: true,
          taxRate: true,
          taxInclusive: true,
        },
      },
      proformaInvoices: {
        select: {
          amountPaid: true,
          invoices: {
            select: {
              status: true,
              total: true,
              balanceDue: true,
              proformaInvoiceId: true,
            },
          },
        },
      },
    },
  });

  return {
    quotesRaw,
    rawFilters,
    total,
    scopeTotal,
    filteredTotalFromStats,
    page,
    needsHelpCount,
  };
}

export async function loadQuotesListPage(
  scope: AccessScope,
  rawFilters: QuoteListFilters
): Promise<QuotesListPagePayload> {
  const {
    quotesRaw,
    total,
    scopeTotal,
    filteredTotalFromStats,
    page,
    needsHelpCount,
  } = await loadQuotesListPageUncached(scope, rawFilters);

  const pageCount = Math.max(1, Math.ceil(total / QUOTE_LIST_PAGE_SIZE));
  const skip = (page - 1) * QUOTE_LIST_PAGE_SIZE;
  const quotes = quotesRaw.map(mapQuoteRow);
  const filtered = quoteListHasFilters(rawFilters);
  const fromRow = total === 0 ? 0 : skip + 1;
  const toRow = Math.min(skip + quotes.length, total);

  return {
    quotes,
    filters: { ...rawFilters, page },
    total,
    scopeTotal,
    filteredTotal: filteredTotalFromStats,
    fromRow,
    toRow,
    pageCount,
    page,
    needsHelpCount,
    filtered,
    filterWarning: quoteListInvertedFilterMessage(rawFilters),
  };
}