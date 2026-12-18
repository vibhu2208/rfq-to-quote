import { startOfDay, startOfMonth, subDays } from "date-fns";
import type { Quote } from "@prisma/client";
import { ensureRequestDbTarget } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/quotes";
import { getDefaultOrganisationId } from "@/lib/accounting/context";
import {
  PIPELINE_QUOTE_STATUSES,
  WON_QUOTE_STATUSES,
} from "@/lib/quote-list";
import { getDashboardLeadKpis } from "@/lib/dashboard/stats-cache";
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

export type DashboardPageData = {
  now: Date;
  monthStart: Date;
  productCount: number;
  quoteCount: number;
  rfqCount: number;
  assistCount: number;
  draftCount: number;
  pipelineCount: number;
  wonThisMonth: number;
  quotesThisMonth: number;
  clientCount: number;
  vendorCount: number;
  invoiceOpenCount: number;
  recentQuotes: Array<{
    id: string;
    quoteNumber: string;
    buyerCompany: string | null;
    buyerName: string | null;
    status: Quote["status"];
    updatedAt: Date;
    grandTotal: unknown;
    needsAssistance: boolean;
  }>;
  assistQuotes: Array<{
    id: string;
    quoteNumber: string;
    buyerCompany: string | null;
    buyerName: string | null;
    status: Quote["status"];
    updatedAt: Date;
    grandTotal: unknown;
    needsAssistance: boolean;
    lastBuyerReplyAt: Date | null;
    lastReplyIntent: string | null;
    assistanceReason: string | null;
    lastAnalysisSummary: string | null;
  }>;
  pipelineQuotes: Array<{
    id: string;
    quoteNumber: string;
    buyerCompany: string | null;
    buyerName: string | null;
    status: Quote["status"];
    updatedAt: Date;
    grandTotal: unknown;
    needsAssistance: boolean;
  }>;
  statusCount: Record<string, number>;
  pipelineValue: number;
  wonValue: number;
  newThisWeek: number;
  leadKpis: Awaited<ReturnType<typeof getDashboardLeadKpis>>;
};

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

export async function loadDashboardPageData(now = new Date()): Promise<DashboardPageData> {
  await ensureRequestDbTarget();
  const monthStart = startOfMonth(now);
  const weekStart = dashboardNewQuotesWeekStart(now);

  const organisationIdPromise = getDefaultOrganisationId();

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
      where: {
        archivedAt: null,
        status: { in: ["NEW", "NEEDS_REVIEW", "PARSED"] },
      },
    }),
    prisma.quote.count({ where: { needsAssistance: true } }),
    prisma.quote.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.quote.aggregate({
      where: { status: { in: [...PIPELINE_STATUSES] } },
      _count: { _all: true },
      _sum: { grandTotal: true },
    }),
    prisma.quote.aggregate({
      where: {
        status: { in: [...WON_STATUSES] },
        updatedAt: { gte: monthStart },
      },
      _count: { _all: true },
      _sum: { grandTotal: true },
    }),
    prisma.quote.count({ where: { createdAt: { gte: monthStart } } }),
    prisma.quote.count({ where: { createdAt: { gte: weekStart } } }),
    prisma.invoice
      .findMany({
        where: {
          status: { in: ["ISSUED", "PARTIALLY_PAID"] },
          balanceDue: { gt: 0 },
        },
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
    organisationIdPromise.then((organisationId) =>
      prisma.party.count({
        where: { organisationId, active: true, type: { not: "OTHER" } },
      })
    ),
    prisma.quote.findMany({
      orderBy: { updatedAt: "desc" },
      take: 6,
      select: recentQuoteSelect,
    }),
    prisma.quote.findMany({
      where: { needsAssistance: true },
      orderBy: { lastBuyerReplyAt: "desc" },
      take: 6,
      select: assistQuoteSelect,
    }),
    prisma.quote.findMany({
      where: { status: { in: [...PIPELINE_STATUSES] } },
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: recentQuoteSelect,
    }),
    getDashboardLeadKpis(),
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

export { sumStatusCounts, PIPELINE_STATUSES, WON_STATUSES };