import { redirect } from "next/navigation";
import { ensureRequestDbTarget, getCachedServerSession } from "@/lib/auth-session";
import { getAccessScope } from "@/lib/access/scope";
import { andWhere, quoteScopeWhere } from "@/lib/access/where";
import { QuotesListClient } from "@/components/quotes-list-client";
import {
  calendarDateQueryParamNeedsNormalize,
  clampQuoteListPage,
  parseQuoteListFilters,
  quoteListDateTimeParamNeedsNormalize,
  quoteListFilterStatsKey,
  quoteListMoneyParamNeedsNormalize,
  quoteListQuery,
  quoteListSourceParamNeedsNormalize,
  quoteListStatusParamNeedsNormalize,
  quoteListWhere,
  QUOTE_LIST_PAGE_SIZE,
} from "@/lib/quote-list";
import { oneBasedListPageParamNeedsNormalize } from "@/lib/products-list-url";
import { loadQuotesListPage } from "@/lib/quotes-list-page-data";
import { getQuoteListFilteredStats } from "@/lib/quotes-list-stats";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function oneQueryValue(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] || "").trim() : (v || "").trim();
}

export default async function QuotesPage({ searchParams }: Props) {
  await ensureRequestDbTarget();
  const session = await getCachedServerSession();
  const scope = await getAccessScope(session);
  if (!scope) {
    redirect("/login");
  }

  const sp = await searchParams;
  const rawFilters = parseQuoteListFilters(sp);
  const where = andWhere(quoteListWhere(rawFilters), quoteScopeWhere(scope));
  const statsKey = `${quoteListFilterStatsKey(rawFilters)}:${scope.userId}:${scope.canViewAllQuotes ? "all" : "own"}`;
  const { total } = await getQuoteListFilteredStats(where, statsKey);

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

  const initial = await loadQuotesListPage(scope, { ...rawFilters, page });

  return <QuotesListClient initial={initial} />;
}