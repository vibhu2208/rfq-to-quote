import type { Prisma } from "@prisma/client";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/quotes";

/** Global assist KPI — cached so sort-only navigations skip an extra DB round trip. */
export async function getQuotesNeedsHelpCount(): Promise<number> {
  return unstable_cache(
    () => prisma.quote.count({ where: { needsAssistance: true } }),
    ["quotes-needs-help-count"],
    { revalidate: 60 }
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
    { revalidate: 60 }
  )();
}