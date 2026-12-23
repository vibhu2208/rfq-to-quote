import type { LeadIntakeFilter } from "@/lib/leads/filters";
import { buildLeadWhere, type LeadFilters } from "@/lib/leads/filters";

/**
 * Default intake for /leads table list, stage tab counts, and /leads/pipeline.
 * Includes JUNK/SKIPPED so exit-stage leads (e.g. DISQUALIFIED) match across views.
 */
export const LEADS_TABLE_DEFAULT_INTAKE_KIND: LeadIntakeFilter = "all";

export function leadsTableIntakeKind(
  raw: LeadIntakeFilter | undefined
): LeadIntakeFilter {
  return raw ?? LEADS_TABLE_DEFAULT_INTAKE_KIND;
}

/** Prisma where for stage counts / pipeline totals at the default table scope. */
export function buildLeadsStageCountWhere(
  filters: Omit<LeadFilters, "intakeKind"> & {
    intakeKind?: LeadIntakeFilter;
  }
) {
  return buildLeadWhere({
    ...filters,
    intakeKind: leadsTableIntakeKind(filters.intakeKind),
  });
}