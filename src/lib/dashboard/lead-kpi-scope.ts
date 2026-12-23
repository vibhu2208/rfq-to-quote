import type { LeadFilters } from "@/lib/leads/filters";
import type { LeadIntakeFilter } from "@/lib/leads/filters";
import { LEADS_TABLE_DEFAULT_INTAKE_KIND } from "@/lib/leads/list-intake-scope";

/** Lead KPI scope for dashboard tiles (requirements only — not junk/skipped mail). */
export function dashboardLeadKpiFilters(): LeadFilters {
  return { intakeKind: "REQUIREMENT" };
}

/** Default intake when the workbench URL has no intakeKind (aligns with /leads/pipeline). */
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
  return LEADS_TABLE_DEFAULT_INTAKE_KIND;
}