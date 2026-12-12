import { unstable_cache, revalidateTag } from "next/cache";
import { computeLeadKpis, type LeadKpis } from "@/lib/leads/kpis";
import { dashboardLeadKpiFilters } from "@/lib/dashboard/lead-kpi-scope";

/** Shared tag for dashboard lead KPIs and related tiles (invalidate on lead/quote writes). */
export const DASHBOARD_STATS_TAG = "dashboard-stats";

const getDashboardLeadKpisCached = unstable_cache(
  () => computeLeadKpis(dashboardLeadKpiFilters(), { profile: "dashboard" }),
  ["dashboard-lead-kpis-v2"],
  { revalidate: 60, tags: [DASHBOARD_STATS_TAG] }
);

export function getDashboardLeadKpis(): Promise<LeadKpis> {
  return getDashboardLeadKpisCached();
}

export function revalidateDashboardStats(): void {
  revalidateTag(DASHBOARD_STATS_TAG, { expire: 0 });
}