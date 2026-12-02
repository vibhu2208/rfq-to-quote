import type { Prisma } from "@prisma/client";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/quotes";
import {
  QUOTE_ASSIST_KPI_TAG,
  QUOTE_LIST_STATS_TAG,
} from "@/lib/quotes-list-stats-cache";

/** Global assist KPI — cached so sort-only navigations skip an extra DB round trip. */
export async function getQuotesNeedsHelpCount(): Promise<number> {
  return unstable_cache(
    () => prisma.quote.count({ where: { needsAssistance: true } }),
    ["quotes-needs-help-count"],
    { revalidate: 30, tags: [QUOTE_ASSIST_KPI_TAG] }
  )();
}

/** Filtered match count and sum — keyed without sort/page so sort-only navigations reuse cache. */
export async function getQuoteListFilteredStats(
  where: Prisma.QuoteWhereInput,
  cacheKey: string
): Promise<{ total: number; filteredTotal: number }> {
  return unstable_cache(
    async () => {
      const [total, totalValue] = await Promise.all([
        prisma.quote.count({ where }),
        prisma.quote.aggregate({ where, _sum: { grandTotal: true } }),
      ]);
      return {
        total,
        filteredTotal: decimalToNumber(totalValue._sum.grandTotal),
      };
    },
    ["quote-list-filtered-stats", cacheKey],
    { revalidate: 30, tags: [QUOTE_LIST_STATS_TAG] }
  )();
}