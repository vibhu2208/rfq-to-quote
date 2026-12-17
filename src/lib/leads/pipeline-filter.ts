import type { LeadPriority } from "@prisma/client";
import { LEAD_PRIORITIES, LEAD_PRIORITY_LABELS } from "@/lib/leads/constants";

/** Matches `/leads` workbench: all intake kinds (REQUIREMENT, JUNK, SKIPPED). */
export const PIPELINE_LEADS_FETCH_URL = "/api/leads?take=500";

export type PipelinePriorityFilter = "" | LeadPriority;

export const PIPELINE_PRIORITY_FILTER_OPTIONS: {
  value: PipelinePriorityFilter;
  label: string;
}[] = [
  { value: "", label: "All priorities" },
  ...LEAD_PRIORITIES.map((value) => ({
    value,
    label: LEAD_PRIORITY_LABELS[value],
  })),
];

export type PipelineFilterState = {
  query: string;
  priority: PipelinePriorityFilter;
};

export type PipelineLeadFilterFields = {
  leadNumber: string;
  customerName: string;
  customerCompany: string;
  subject: string;
  rawText: string;
  assignedToName: string | null;
  priority: string;
};

export function pipelineFiltersActive(filters: PipelineFilterState): boolean {
  return Boolean(filters.query.trim()) || Boolean(filters.priority);
}

export function pipelineLeadMatchesSearch(
  lead: PipelineLeadFilterFields,
  rawQuery: string
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    lead.leadNumber,
    lead.customerName,
    lead.customerCompany,
    lead.subject,
    lead.rawText,
    lead.assignedToName ?? "",
  ]
    .join("\n")
    .toLowerCase();
  return haystack.includes(q);
}

export function pipelineLeadMatchesPriority(
  leadPriority: string,
  filter: PipelinePriorityFilter
): boolean {
  if (!filter) return true;
  return leadPriority === filter;
}

export function filterPipelineLeads<T extends PipelineLeadFilterFields>(
  leads: T[],
  filters: PipelineFilterState
): T[] {
  return leads.filter(
    (lead) =>
      pipelineLeadMatchesSearch(lead, filters.query) &&
      pipelineLeadMatchesPriority(lead.priority, filters.priority)
  );
}

export function groupPipelineLeadsByStage<T extends { leadStage: string }>(
  leads: T[],
  stages: readonly string[]
): Record<string, T[]> {
  const map = Object.fromEntries(stages.map((s) => [s, [] as T[]])) as Record<
    string,
    T[]
  >;
  for (const row of leads) {
    const bucket = map[row.leadStage];
    if (bucket) bucket.push(row);
    else map[row.leadStage] = [row];
  }
  return map;
}