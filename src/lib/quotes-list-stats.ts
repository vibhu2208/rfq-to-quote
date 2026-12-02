import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";

/** Global assist KPI — cached so sort-only navigations skip an extra DB round trip. */
export async function getQuotesNeedsHelpCount(): Promise<number> {
  return unstable_cache(
    () => prisma.quote.count({ where: { needsAssistance: true } }),
    ["quotes-needs-help-count"],
    { revalidate: 60 }
  )();
}