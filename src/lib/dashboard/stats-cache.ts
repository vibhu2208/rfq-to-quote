import { unstable_cache, revalidateTag } from "next/cache";
import { computeLeadKpis, type LeadKpis } from "@/lib/leads/kpis";
import { dashboardLeadKpiFilters } from "@/lib/dashboard/lead-kpi-scope";
import { getDbTarget, runWithDbTarget } from "@/lib/db-context";

/** Shared tag for dashboard lead KPIs and related tiles (invalidate on lead/quote writes). */
export const DASHBOARD_STATS_TAG = "dashboard-stats";

export function getDashboardLeadKpis(): Promise<LeadKpis> {
  const target = getDbTarget();
  return unstable_cache(
    () =>
      runWithDbTarget(target, () =>
        computeLeadKpis(dashboardLeadKpiFilters(), { profile: "dashboard" })
      ),
    ["dashboard-lead-kpis-v2", target],
    { revalidate: 60, tags: [DASHBOARD_STATS_TAG] }
  )();
}

export function revalidateDashboardStats(): void {
  revalidateTag(DASHBOARD_STATS_TAG, { expire: 0 });
}