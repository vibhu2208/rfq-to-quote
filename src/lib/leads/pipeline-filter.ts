import type { LeadPriority } from "@prisma/client";
import { LEAD_PRIORITIES, LEAD_PRIORITY_LABELS } from "@/lib/leads/constants";

import { pipelineLeadsFetchUrl } from "@/lib/leads/pipeline-list-fetch";

/** Default pipeline fetch (no toolbar filters). */
export const PIPELINE_LEADS_FETCH_URL = pipelineLeadsFetchUrl({
  query: "",
  priority: "",
  assignee: "",
  stage: "",
  channel: "",
  category: "",
});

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
  assignee: string;
  stage: string;
  channel: string;
  category: string;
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
  return Boolean(
    filters.query.trim() ||
      filters.priority ||
      filters.assignee ||
      filters.stage ||
      filters.channel ||
      filters.category.trim()
  );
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

export function pipelineLeadMatchesAssignee(
  assignedToUserId: string | null | undefined,
  filter: string
): boolean {
  if (!filter) return true;
  if (filter === "unassigned") return !assignedToUserId;
  return assignedToUserId === filter;
}

export function pipelineLeadMatchesStage(
  leadStage: string,
  filter: string
): boolean {
  if (!filter) return true;
  return leadStage === filter;
}

export function pipelineLeadMatchesChannel(
  channel: string | null | undefined,
  filter: string
): boolean {
  if (!filter) return true;
  return (channel || "").toLowerCase() === filter.toLowerCase();
}

export function pipelineLeadMatchesCategory(
  category: string | null | undefined,
  filter: string
): boolean {
  const q = filter.trim().toLowerCase();
  if (!q) return true;
  return (category || "").toLowerCase().includes(q);
}

export function filterPipelineLeads<
  T extends PipelineLeadFilterFields & {
    leadStage?: string;
    channel?: string | null;
    parsedCategory?: string | null;
    assignedTo?: { id: string } | null;
  },
>(leads: T[], filters: PipelineFilterState): T[] {
  return leads.filter(
    (lead) =>
      pipelineLeadMatchesSearch(lead, filters.query) &&
      pipelineLeadMatchesPriority(lead.priority, filters.priority) &&
      pipelineLeadMatchesAssignee(lead.assignedTo?.id, filters.assignee) &&
      pipelineLeadMatchesStage(lead.leadStage || "", filters.stage) &&
      pipelineLeadMatchesChannel(lead.channel, filters.channel) &&
      pipelineLeadMatchesCategory(lead.parsedCategory, filters.category)
  );
}

export function pipelineStageCounts(
  byStage: Record<string, unknown[] | undefined>,
  stages: readonly string[]
): number {
  return stages.reduce(
    (sum, stage) =>
      sum + (Array.isArray(byStage[stage]) ? byStage[stage].length : 0),
    0
  );
}

export type PipelineLeadSummaryInput = {
  processCount: number;
  exitCount: number;
  totalCount: number;
  visibleCount: number;
  filtersActive: boolean;
};

/** Header line after the qualification flow arrow list. */
export function formatPipelineLeadSummary({
  processCount,
  exitCount,
  totalCount,
  visibleCount,
  filtersActive,
}: PipelineLeadSummaryInput): string {
  if (filtersActive) {
    if (exitCount > 0) {
      return `${visibleCount} of ${totalCount} leads (${processCount} in flow · ${exitCount} exit)`;
    }
    return `${visibleCount} of ${totalCount} leads`;
  }
  if (exitCount > 0) {
    return `${processCount} in flow · ${exitCount} exit (${totalCount} total)`;
  }
  return `${totalCount} leads`;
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