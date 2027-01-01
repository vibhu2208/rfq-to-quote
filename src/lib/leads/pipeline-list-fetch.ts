import { LEADS_TABLE_DEFAULT_INTAKE_KIND } from "@/lib/leads/list-intake-scope";
import { buildLeadsSearchParams, type LeadsListFilters } from "@/lib/leads/query";
import type { PipelineFilterState } from "@/lib/leads/pipeline-filter";

const PIPELINE_LEADS_TAKE = 500;

/** Shared scope for /leads/pipeline data loads (matches table default intake). */
export function buildPipelineLeadsListFilters(
  toolbar: PipelineFilterState
): LeadsListFilters {
  return {
    take: PIPELINE_LEADS_TAKE,
    skip: 0,
    intakeKind: LEADS_TABLE_DEFAULT_INTAKE_KIND,
    q: toolbar.query.trim(),
    stage: "",
    priority: toolbar.priority,
    channel: "",
    assignedToUserId: "",
    category: "",
    datePreset: "all",
    dateFrom: "",
    dateTo: "",
    slaStatus: "",
    openRfq: false,
    sort: "created",
    dir: "desc",
    includeCounts: true,
  };
}

export function pipelineLeadsFetchUrl(toolbar: PipelineFilterState): string {
  const params = buildLeadsSearchParams(buildPipelineLeadsListFilters(toolbar));
  return `/api/leads?${params.toString()}`;
}