import type { LeadPriority } from "@prisma/client";
import { LEAD_PRIORITIES } from "@/lib/leads/constants";
import {
  buildLeadsWorkbenchSearchParams,
  normalizeLeadsWorkbenchPriorityParam,
  type LeadsWorkbenchUrlState,
} from "@/lib/leads/query";
import type {
  PipelineFilterState,
  PipelinePriorityFilter,
} from "@/lib/leads/pipeline-filter";

export function normalizePipelinePriorityFilter(
  raw: string | null | undefined
): PipelinePriorityFilter {
  const normalized = normalizeLeadsWorkbenchPriorityParam(raw ?? "");
  if (!normalized) return "";
  return LEAD_PRIORITIES.includes(normalized as LeadPriority)
    ? (normalized as LeadPriority)
    : "";
}

/** Read pipeline toolbar filters from the address bar (`q`, `priority`). */
export function parsePipelineFiltersFromSearchParams(
  params: URLSearchParams
): PipelineFilterState {
  return {
    query: (params.get("q") ?? "").trim(),
    priority: normalizePipelinePriorityFilter(params.get("priority")),
  };
}

/** Serialize pipeline filters; omits empty / default values. */
export function buildPipelineFiltersSearchParams(
  filters: PipelineFilterState
): URLSearchParams {
  const params = new URLSearchParams();
  const q = filters.query.trim();
  if (q) params.set("q", q);
  if (filters.priority) params.set("priority", filters.priority);
  return params;
}

export function leadsPipelineListPath(filters: PipelineFilterState): string {
  const qs = buildPipelineFiltersSearchParams(filters).toString();
  return qs ? `/leads/pipeline?${qs}` : "/leads/pipeline";
}

/** Carry compatible `q` / `priority` onto `/leads/pipeline`. */
export function leadsPipelineViewPathFromSearchParams(
  source: URLSearchParams
): string {
  return leadsPipelineListPath(parsePipelineFiltersFromSearchParams(source));
}

/** Carry compatible `q` / `priority` onto the table leads path (default `/leads`). */
export function leadsTableViewPathFromSearchParams(
  source: URLSearchParams,
  tablePath = "/leads"
): string {
  const shared = buildPipelineFiltersSearchParams(
    parsePipelineFiltersFromSearchParams(source)
  );
  const qs = shared.toString();
  return qs ? `${tablePath}?${qs}` : tablePath;
}

/** Saved-view selection always reopens on page 1 (strip stale `?page=`). */
export function leadsWorkbenchPatchForSavedView(
  viewFilters: Record<string, unknown>
): Pick<
  LeadsWorkbenchUrlState,
  | "page"
  | "q"
  | "stage"
  | "priority"
  | "channel"
  | "assignee"
  | "category"
  | "datePreset"
  | "dateFrom"
  | "dateTo"
  | "slaStatus"
> {
  return {
    page: 0,
    q: String(viewFilters.q || ""),
    stage: String(viewFilters.stage || ""),
    priority: String(viewFilters.priority || ""),
    channel: String(viewFilters.channel || ""),
    assignee: String(viewFilters.assignee || ""),
    category: String(viewFilters.category || ""),
    datePreset: String(viewFilters.datePreset || "all"),
    dateFrom: String(viewFilters.dateFrom || ""),
    dateTo: String(viewFilters.dateTo || ""),
    slaStatus: String(viewFilters.slaStatus || ""),
  };
}

export function buildLeadsWorkbenchSearchParamsAfterSavedView(
  current: LeadsWorkbenchUrlState,
  viewFilters: Record<string, unknown>,
  presetQuery?: Record<string, string>
): URLSearchParams {
  return buildLeadsWorkbenchSearchParams(
    { ...current, ...leadsWorkbenchPatchForSavedView(viewFilters) },
    presetQuery
  );
}