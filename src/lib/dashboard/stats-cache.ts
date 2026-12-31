import { unstable_cache, revalidateTag } from "next/cache";
import type { AccessScope } from "@/lib/access/scope";
import { leadScopeWhere } from "@/lib/access/where";
import type { LeadKpis } from "@/lib/leads/kpis";
import { dashboardLeadKpiFilters } from "@/lib/dashboard/lead-kpi-scope";
import { getDbTarget, runWithDbTarget } from "@/lib/db-context";

/** Shared tag for dashboard lead KPIs and related tiles (invalidate on lead/quote writes). */
export const DASHBOARD_STATS_TAG = "dashboard-stats";

export function dashboardAccessCacheKey(scope: AccessScope): string[] {
  return [
    scope.userId,
    scope.canViewAllLeads ? "leads-all" : "leads-own",
    scope.canViewAllQuotes ? "quotes-all" : "quotes-own",
    scope.canViewAllParties ? "parties-all" : "parties-own",
    scope.canViewAllInvoices ? "invoices-all" : "invoices-own",
  ];
}

export function getDashboardLeadKpis(scope: AccessScope): Promise<LeadKpis> {
  const target = getDbTarget();
  return unstable_cache(
    async () => {
      const { computeLeadKpis } = await import("@/lib/leads/kpis");
      return runWithDbTarget(target, () =>
        computeLeadKpis(dashboardLeadKpiFilters(), {
          profile: "dashboard",
          scopeWhere: leadScopeWhere(scope),
        })
      );
    },
    ["dashboard-lead-kpis-v3", target, ...dashboardAccessCacheKey(scope)],
    { revalidate: 60, tags: [DASHBOARD_STATS_TAG] }
  )();
}

export function revalidateDashboardStats(): void {
  revalidateTag(DASHBOARD_STATS_TAG, { expire: 0 });
}