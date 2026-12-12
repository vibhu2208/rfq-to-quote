import type { LeadFilters } from "@/lib/leads/filters";
import type { LeadIntakeFilter } from "@/lib/leads/filters";

/** Lead KPI scope shared by the dashboard and the default /leads workbench view. */
export function dashboardLeadKpiFilters(): LeadFilters {
  return { intakeKind: "REQUIREMENT" };
}

/** Default intake tab when the workbench URL has no intakeKind. */
export function leadsWorkbenchDefaultIntakeKind(
  presetQuery?: Record<string, string>
): LeadIntakeFilter {
  if (
    presetQuery?.hotOnly ||
    presetQuery?.wonOnly ||
    presetQuery?.lostOnly ||
    presetQuery?.mine
  ) {
    return "REQUIREMENT";
  }
  return "REQUIREMENT";
}