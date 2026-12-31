import Link from "next/link";
import { redirect } from "next/navigation";
import { ensureRequestDbTarget, getCachedServerSession } from "@/lib/auth-session";
import { getAccessScope } from "@/lib/access/scope";
import { andWhere, quoteScopeWhere } from "@/lib/access/where";
import { prisma } from "@/lib/prisma";
import { QuotesFilters } from "@/components/quotes-filters";
import { QuotesListTable, type QuotesListRow } from "@/components/quotes-list-table";
import { decimalToNumber } from "@/lib/quotes";
import {
  calendarDateQueryParamNeedsNormalize,
  clampQuoteListPage,
  parseQuoteListFilters,
  quoteListFilterStatsKey,
  quoteListHasFilters,
  quoteListInvertedFilterMessage,
  quoteListDateTimeParamNeedsNormalize,
  quoteListMoneyParamNeedsNormalize,
  quoteListOrderBy,
  quoteListQuery,
  quoteListSourceParamNeedsNormalize,
  quoteListStatusParamNeedsNormalize,
  quoteListWhere,
  QUOTE_LIST_PAGE_SIZE,
} from "@/lib/quote-list";
import { oneBasedListPageParamNeedsNormalize } from "@/lib/products-list-url";
import {
  getQuoteListFilteredStats,
  getQuotesNeedsHelpCount,
} from "@/lib/quotes-list-stats";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function oneQueryValue(
  v: string | string[] | undefined
): string {
  return Array.isArray(v) ? (v[0] || "").trim() : (v || "").trim();
}

export default async function QuotesPage({ searchParams }: Props) {
  await ensureRequestDbTarget();
  const session = await getCachedServerSession();
  const scope = await getAccessScope(session);
  const sp = await searchParams;
  const rawFilters = parseQuoteListFilters(sp);
  const where = scope
    ? andWhere(quoteListWhere(rawFilters), quoteScopeWhere(scope))
    : { id: "__none__" };
  const statsKey = `${quoteListFilterStatsKey(rawFilters)}:${scope?.userId || "anon"}:${scope?.canViewAllQuotes ? "all" : "own"}`;

  const [{ total, filteredTotal: filteredTotalFromStats }, needsHelpCount] =
    await Promise.all([
      getQuoteListFilteredStats(where, statsKey),
      getQuotesNeedsHelpCount(scope ? quoteScopeWhere(scope) : { id: "__none__" }),
    ]);

  const page = clampQuoteListPage(
    rawFilters.page,
    total,
    QUOTE_LIST_PAGE_SIZE
  );
  const rawPage = oneQueryValue(sp.page);
  const rawMin = oneQueryValue(sp.min);
  const rawMax = oneQueryValue(sp.max);
  const rawFrom = oneQueryValue(sp.from);
  const rawTo = oneQueryValue(sp.to);
  const rawStatus = oneQueryValue(sp.status);
  const rawSource = oneQueryValue(sp.source);
  const rawCreated = oneQueryValue(sp.created);
  const rawUpdatedAt = oneQueryValue(sp.updatedAt);
  if (
    oneBasedListPageParamNeedsNormalize(rawPage || null, page) ||
    page !== rawFilters.page ||
    quoteListMoneyParamNeedsNormalize(rawMin || null, rawFilters.min) ||
    quoteListMoneyParamNeedsNormalize(rawMax || null, rawFilters.max) ||
    calendarDateQueryParamNeedsNormalize(rawFrom || null, rawFilters.from) ||
    calendarDateQueryParamNeedsNormalize(rawTo || null, rawFilters.to) ||
    quoteListStatusParamNeedsNormalize(rawStatus || null) ||
    quoteListSourceParamNeedsNormalize(rawSource || null) ||
    quoteListDateTimeParamNeedsNormalize(rawCreated || null, rawFilters.created) ||
    quoteListDateTimeParamNeedsNormalize(rawUpdatedAt || null, rawFilters.updatedAt)
  ) {
    redirect(quoteListQuery({ ...rawFilters, page }, page));
  }
  const filters = rawFilters;
  const skip = (page - 1) * QUOTE_LIST_PAGE_SIZE;

  const quotes = await prisma.quote.findMany({
    where,
    orderBy: quoteListOrderBy(filters),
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
        },
      },
    },
  });

  const pageCount = Math.max(1, Math.ceil(total / QUOTE_LIST_PAGE_SIZE));
  const filtered = quoteListHasFilters(filters);
  const fromRow = total === 0 ? 0 : skip + 1;
  const toRow = Math.min(skip + quotes.length, total);
  const filteredTotal = filteredTotalFromStats;

  const rows: QuotesListRow[] = quotes.map((q) => ({
    id: q.id,
    quoteNumber: q.quoteNumber,
    quoteName: q.quoteName,
    remarks: q.remarks,
    status: q.status,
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
    grandTotal: decimalToNumber(q.grandTotal),
    ownerName: q.owner?.name || q.owner?.email || "",
    attachmentCount: q._count.attachments,
    lines: q.lineItems.map((line) => ({
      aliasName: line.aliasName,
      description: line.description,
      qty: decimalToNumber(line.qty),
      unitPrice: decimalToNumber(line.unitPrice),
      discountPercent: decimalToNumber(line.discountPercent),
    })),
  }));

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-white/80 shadow-[0_4px_16px_rgba(11,43,38,0.06)]">
      <QuotesFilters filters={filters} total={total} needsHelpCount={needsHelpCount} />

      {quotes.length === 0 && !filtered ? (
        <QuotesEmptyState
          filtered={filtered}
          filterWarning={quoteListInvertedFilterMessage(filters)}
        />
      ) : (
        <QuotesListTable
          quotes={rows}
          filters={filters}
          total={total}
          filteredTotal={filteredTotal}
          fromRow={fromRow}
          toRow={toRow}
          pageCount={pageCount}
        />
      )}
    </div>
  );
}

function QuotesEmptyState({
  filtered,
  filterWarning,
}: {
  filtered: boolean;
  filterWarning: string | null;
}) {
  return (
    <div className="px-3 py-12 text-center text-sm text-mid-green">
      {filtered ? (
        <>
          {filterWarning ? (
            <span className="mb-2 block text-amber-900">{filterWarning}</span>
          ) : null}
          No quotes match these filters.{" "}
          <Link href="/quotes" className="underline">
            Clear filters
          </Link>
        </>
      ) : (
        <>
          No quotes yet.{" "}
          <Link href="/quotes/generate" className="underline">
            Generate from a requirement
          </Link>
          ,{" "}
          <Link href="/quotes/new" className="underline">
            start blank
          </Link>
          , or use New → Import CSV / Excel.
        </>
      )}
    </div>
  );
}
