import type { Prisma } from "@prisma/client";
import { unstable_cache } from "next/cache";
import { getDbTarget, runWithDbTarget } from "@/lib/db-context";
import { prisma } from "@/lib/prisma";
import { sumQuoteGrandTotalsForListFooter } from "@/lib/quote-amount-limits";
import { decimalToNumber } from "@/lib/quotes";
import {
  QUOTE_ASSIST_KPI_TAG,
  QUOTE_LIST_STATS_TAG,
} from "@/lib/quotes-list-stats-cache";

/** Global assist KPI — cached so sort-only navigations skip an extra DB round trip. */
export async function getQuotesNeedsHelpCount(
  scopeWhere: Prisma.QuoteWhereInput = {}
): Promise<number> {
  const target = getDbTarget();
  const scopeKey = JSON.stringify(scopeWhere);
  return unstable_cache(
    () =>
      runWithDbTarget(target, () =>
        prisma.quote.count({
          where: { AND: [{ needsAssistance: true }, scopeWhere] },
        })
      ),
    ["quotes-needs-help-count", target, scopeKey],
    { revalidate: 30, tags: [QUOTE_ASSIST_KPI_TAG] }
  )();
}

/** All quotes visible to the user (scope only, no list filters) — for “N of M quotes” header. */
export async function getQuotesScopeTotal(
  scopeWhere: Prisma.QuoteWhereInput
): Promise<number> {
  const target = getDbTarget();
  const scopeKey = JSON.stringify(scopeWhere);
  return unstable_cache(
    () =>
      runWithDbTarget(target, () =>
        prisma.quote.count({ where: scopeWhere })
      ),
    ["quotes-scope-total", target, scopeKey],
    { revalidate: 30, tags: [QUOTE_LIST_STATS_TAG] }
  )();
}

/** Filtered match count and sum — keyed without sort/page so sort-only navigations reuse cache. */
export async function getQuoteListFilteredStats(
  where: Prisma.QuoteWhereInput,
  cacheKey: string
): Promise<{ total: number; filteredTotal: number }> {
  const target = getDbTarget();
  return unstable_cache(
    () =>
      runWithDbTarget(target, async () => {
        const [total, grandTotals] = await Promise.all([
          prisma.quote.count({ where }),
          prisma.quote.findMany({ where, select: { grandTotal: true } }),
        ]);
        return {
          total,
          filteredTotal: sumQuoteGrandTotalsForListFooter(
            grandTotals.map((row) => decimalToNumber(row.grandTotal))
          ),
        };
      }),
    ["quote-list-filtered-stats", cacheKey, target],
    { revalidate: 30, tags: [QUOTE_LIST_STATS_TAG] }
  )();
}