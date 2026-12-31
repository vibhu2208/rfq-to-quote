import { format, startOfDay, startOfMonth, subDays } from "date-fns";
import { unstable_cache } from "next/cache";
import { ensureRequestDbTarget } from "@/lib/auth-session";
import type { DashboardPageDataJson } from "@/lib/dashboard/json";
import { serializeDashboardPageData } from "@/lib/dashboard/json";
import type { DashboardPageData } from "@/lib/dashboard/types";
import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/quotes";
import { getDefaultOrganisationId } from "@/lib/accounting/context";
import type { AccessScope } from "@/lib/access/scope";
import {
  andWhere,
  invoiceScopeWhere,
  leadScopeWhere,
  partyScopeWhere,
  quoteScopeWhere,
} from "@/lib/access/where";
import {
  PIPELINE_QUOTE_STATUSES,
  WON_QUOTE_STATUSES,
} from "@/lib/quote-list";
import {
  DASHBOARD_STATS_TAG,
  dashboardAccessCacheKey,
  getDashboardLeadKpis,
} from "@/lib/dashboard/stats-cache";
import { getDbTarget, runWithDbTarget } from "@/lib/db-context";
import { vendorDirectoryWhereClause } from "@/lib/vendor-ledger-head";
import { countOpenInvoices } from "@/lib/accounting/invoice-ledger-balance";

const PIPELINE_STATUSES = PIPELINE_QUOTE_STATUSES;
const WON_STATUSES = WON_QUOTE_STATUSES;

const recentQuoteSelect = {
  id: true,
  quoteNumber: true,
  buyerCompany: true,
  buyerName: true,
  status: true,
  updatedAt: true,
  grandTotal: true,
  needsAssistance: true,
} as const;

const assistQuoteSelect = {
  ...recentQuoteSelect,
  lastBuyerReplyAt: true,
  lastReplyIntent: true,
  assistanceReason: true,
  lastAnalysisSummary: true,
} as const;

export type { DashboardPageData } from "@/lib/dashboard/types";

function sumStatusCounts(
  statusCount: Record<string, number>,
  statuses: readonly string[]
): number {
  return statuses.reduce((sum, status) => sum + (statusCount[status] ?? 0), 0);
}

/** Start of the inclusive 7-calendar-day window ending today (DateRangePicker “Last 7 days”). */
export function dashboardNewQuotesWeekStart(now: Date): Date {
  return startOfDay(subDays(now, 6));
}

async function loadDashboardPageDataUncached(
  now: Date,
  scope: AccessScope
): Promise<DashboardPageData> {
  const monthStart = startOfMonth(now);
  const weekStart = dashboardNewQuotesWeekStart(now);
  const quoteWhere = quoteScopeWhere(scope);
  const leadWhere = leadScopeWhere(scope);
  const invoiceWhere = invoiceScopeWhere(scope);

  const [
    productCount,
    rfqCount,
    assistCount,
    statusGroups,
    pipelineMonth,
    wonMonth,
    quotesThisMonth,
    newThisWeek,
    invoiceOpenCount,
    vendorCount,
    clientCount,
    recentQuotes,
    assistQuotes,
    pipelineQuotes,
    leadKpis,
  ] = await Promise.all([
    prisma.product.count({ where: { active: true } }),
    prisma.rfq.count({
      where: andWhere(
        {
          archivedAt: null,
          status: { in: ["NEW", "NEEDS_REVIEW", "PARSED"] },
        },
        leadWhere
      ),
    }),
    prisma.quote.count({
      where: andWhere({ needsAssistance: true }, quoteWhere),
    }),
    prisma.quote.groupBy({
      by: ["status"],
      where: quoteWhere,
      _count: { _all: true },
    }),
    prisma.quote.aggregate({
      where: andWhere({ status: { in: [...PIPELINE_STATUSES] } }, quoteWhere),
      _count: { _all: true },
      _sum: { grandTotal: true },
    }),
    prisma.quote.aggregate({
      where: andWhere(
        {
          status: { in: [...WON_STATUSES] },
          updatedAt: { gte: monthStart },
        },
        quoteWhere
      ),
      _count: { _all: true },
      _sum: { grandTotal: true },
    }),
    prisma.quote.count({
      where: andWhere({ createdAt: { gte: monthStart } }, quoteWhere),
    }),
    prisma.quote.count({
      where: andWhere({ createdAt: { gte: weekStart } }, quoteWhere),
    }),
    prisma.invoice
      .findMany({
        where: andWhere(
          {
            status: { in: ["ISSUED", "PARTIALLY_PAID"] },
            balanceDue: { gt: 0 },
          },
          invoiceWhere
        ),
        select: {
          total: true,
          balanceDue: true,
          status: true,
          proformaInvoiceId: true,
          proformaInvoice: { select: { amountPaid: true } },
        },
      })
      .then(countOpenInvoices),
    prisma.vendor.count({ where: vendorDirectoryWhereClause() }),
    getDefaultOrganisationId().then((organisationId) =>
      organisationId
        ? prisma.party.count({
            where: andWhere(
              { organisationId, active: true, type: { not: "OTHER" } },
              partyScopeWhere(scope)
            ),
          })
        : 0
    ),
    prisma.quote.findMany({
      where: quoteWhere,
      orderBy: { updatedAt: "desc" },
      take: 6,
      select: recentQuoteSelect,
    }),
    prisma.quote.findMany({
      where: andWhere({ needsAssistance: true }, quoteWhere),
      orderBy: { lastBuyerReplyAt: "desc" },
      take: 6,
      select: assistQuoteSelect,
    }),
    prisma.quote.findMany({
      where: andWhere({ status: { in: [...PIPELINE_STATUSES] } }, quoteWhere),
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: recentQuoteSelect,
    }),
    getDashboardLeadKpis(scope),
  ]);

  const statusCount = Object.fromEntries(
    statusGroups.map((g) => [g.status, g._count._all])
  ) as Record<string, number>;

  const quoteCount = statusGroups.reduce((sum, g) => sum + g._count._all, 0);
  const draftCount = statusCount.DRAFT ?? 0;
  const pipelineCount = pipelineMonth._count._all;
  const pipelineValue = decimalToNumber(pipelineMonth._sum.grandTotal);
  const wonThisMonth = wonMonth._count._all;
  const wonValue = decimalToNumber(wonMonth._sum.grandTotal);

  return {
    now,
    monthStart,
    productCount,
    quoteCount,
    rfqCount,
    assistCount,
    draftCount,
    pipelineCount,
    wonThisMonth,
    quotesThisMonth,
    clientCount,
    vendorCount,
    invoiceOpenCount,
    recentQuotes,
    assistQuotes,
    pipelineQuotes,
    statusCount,
    pipelineValue,
    wonValue,
    newThisWeek,
    leadKpis,
  };
}

export async function loadDashboardPageData(
  scope: AccessScope,
  now = new Date()
): Promise<DashboardPageDataJson> {
  await ensureRequestDbTarget();
  const target = getDbTarget();
  const minuteBucket = format(now, "yyyy-MM-dd'T'HH:mm");
  return unstable_cache(
    () =>
      runWithDbTarget(target, async () => {
        const raw = await loadDashboardPageDataUncached(now, scope);
        return serializeDashboardPageData(raw);
      }),
    [
      "dashboard-page-data-v3",
      target,
      minuteBucket,
      ...dashboardAccessCacheKey(scope),
    ],
    { revalidate: 45, tags: [DASHBOARD_STATS_TAG] }
  )();
}

export { sumStatusCounts, PIPELINE_STATUSES, WON_STATUSES };