import type { LeadRow, LeadUser } from "@/components/leads/types";
import {
  calendarDateQueryParamNeedsNormalize,
  parseCalendarDateQueryParam,
} from "@/lib/calendar-date-param";
import type { LeadIntakeFilter } from "@/lib/leads/filters";
import { normalizeLeadPriorityQuery } from "@/lib/leads/filters";
import { leadsWorkbenchDefaultIntakeKind } from "@/lib/dashboard/lead-kpi-scope";
import { LEAD_STAGES } from "@/lib/leads/constants";
import type { LeadStage } from "@prisma/client";
import {
  oneBasedListPageParamNeedsNormalize,
  parseProductsPageParam,
} from "@/lib/products-list-url";

export const LEADS_PAGE_SIZE = 50;

/** 0-based page index from the URL (`?page=1` or omitted is first). */
export function parseLeadsPageParam(raw: string | null | undefined): number {
  return Math.max(0, parseProductsPageParam(raw) - 1);
}

/** Clamp an out-of-range page index (e.g. stale `?page=1` on a single-page list). */
export function clampLeadsPageIndex(
  page: number,
  total: number,
  pageSize: number = LEADS_PAGE_SIZE
): number {
  if (total <= 0) return 0;
  const maxPage = Math.max(0, Math.ceil(total / pageSize) - 1);
  const index = Number.isFinite(page) ? Math.max(0, Math.floor(page)) : 0;
  return Math.min(index, maxPage);
}

/**
 * When the URL `page` is out of range, returns the clamped index to write back; otherwise null.
 */
export function leadsWorkbenchUrlPageClamp(
  urlPageRaw: string | null | undefined,
  total: number,
  pageSize: number = LEADS_PAGE_SIZE
): number | null {
  const urlPage = parseLeadsPageParam(urlPageRaw);
  const clamped = clampLeadsPageIndex(urlPage, total, pageSize);
  return clamped !== urlPage ? clamped : null;
}

/** True when `?page=` should be rewritten (invalid, clamped, or canonical page 1). */
export function leadsListPageUrlNeedsNormalize(
  urlPageRaw: string | null | undefined,
  total: number,
  pageSize: number = LEADS_PAGE_SIZE
): boolean {
  const index = parseLeadsPageParam(urlPageRaw);
  const clamped = clampLeadsPageIndex(index, total, pageSize);
  if (clamped !== index) return true;
  return oneBasedListPageParamNeedsNormalize(urlPageRaw, clamped + 1);
}

/** True when React page index should be written to the address bar (pagination, clamp, stale `?page=`). */
export function leadsWorkbenchPageOutOfSyncWithUrl(
  pageIndex: number,
  urlPageRaw: string | null | undefined,
  total: number,
  pageSize: number = LEADS_PAGE_SIZE
): boolean {
  if (leadsListPageUrlNeedsNormalize(urlPageRaw, total, pageSize)) return true;
  const urlIndex = parseLeadsPageParam(urlPageRaw);
  return pageIndex !== urlIndex;
}

export type LeadsListFilters = {
  take?: number;
  skip?: number;
  /** When false, list API skips stage/intake aggregations (faster first paint). */
  includeCounts?: boolean;
  intakeKind?: LeadIntakeFilter | "all" | string;
  q?: string;
  stage?: string;
  priority?: string;
  channel?: string;
  assignedToUserId?: string;
  category?: string;
  datePreset?: string;
  dateFrom?: string;
  dateTo?: string;
  slaStatus?: string;
  /** NEW / NEEDS_REVIEW / PARSED — dashboard Open RFQs drill-down. */
  openRfq?: boolean;
  /** Extra preset query params (mine, hotOnly, etc.) */
  presetQuery?: string | Record<string, string>;
  sort?: string;
  dir?: "asc" | "desc";
};

/** Browser-URL state for LeadsWorkbench (survives navigate → browser back). */
export type LeadsWorkbenchUrlState = {
  intakeKind: LeadIntakeFilter;
  q: string;
  stage: string;
  priority: string;
  channel: string;
  assignee: string;
  category: string;
  datePreset: string;
  dateFrom: string;
  dateTo: string;
  slaStatus: string;
  page: number;
  leadId: string | null;
  /** Dashboard "Open RFQs" drill-down: NEW, NEEDS_REVIEW, PARSED. */
  openRfq?: boolean;
  sort: string;
  dir: "asc" | "desc";
};

const WORKBENCH_INTAKE_VALUES = new Set<LeadIntakeFilter>([
  "all",
  "review",
  "REQUIREMENT",
  "JUNK",
  "SKIPPED",
]);

export function defaultWorkbenchIntakeKind(
  presetQuery?: Record<string, string>
): LeadIntakeFilter {
  return leadsWorkbenchDefaultIntakeKind(presetQuery);
}

export function normalizeLeadsWorkbenchStageParam(raw: string): string {
  const t = raw.trim();
  if (!t) return "";
  if (LEAD_STAGES.includes(t as LeadStage)) return t;
  const canonical = t.toUpperCase().replace(/[\s-]+/g, "_");
  return LEAD_STAGES.includes(canonical as LeadStage) ? canonical : "";
}

export function leadsWorkbenchStageParamNeedsNormalize(
  raw: string | null | undefined
): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return false;
  return normalizeLeadsWorkbenchStageParam(trimmed) !== trimmed;
}

/** Rewrite URL when invalid calendar dates, stage, or stray `from`/`to` params are present. */
export function leadsWorkbenchSearchParamsNeedNormalize(
  params: URLSearchParams
): boolean {
  if (leadsWorkbenchStageParamNeedsNormalize(params.get("stage"))) return true;
  if (
    calendarDateQueryParamNeedsNormalize(
      params.get("dateFrom"),
      parseCalendarDateQueryParam(params.get("dateFrom"))
    )
  ) {
    return true;
  }
  if (
    calendarDateQueryParamNeedsNormalize(
      params.get("dateTo"),
      parseCalendarDateQueryParam(params.get("dateTo"))
    )
  ) {
    return true;
  }
  if ((params.get("from") ?? "").trim()) return true;
  if ((params.get("to") ?? "").trim()) return true;
  return false;
}

export function normalizeLeadsWorkbenchPriorityParam(raw: string): string {
  const t = raw.trim();
  if (!t) return "";
  return normalizeLeadPriorityQuery(t) ?? "";
}

export function parseLeadsWorkbenchSearchParams(
  params: URLSearchParams,
  presetQuery?: Record<string, string>
): LeadsWorkbenchUrlState {
  const intakeRaw = params.get("intakeKind");
  const intakeKind =
    intakeRaw && WORKBENCH_INTAKE_VALUES.has(intakeRaw as LeadIntakeFilter)
      ? (intakeRaw as LeadIntakeFilter)
      : defaultWorkbenchIntakeKind(presetQuery);

  const page = parseLeadsPageParam(params.get("page"));
  const leadId = params.get("leadId")?.trim() || null;

  return {
    intakeKind,
    q: params.get("q") || "",
    stage: normalizeLeadsWorkbenchStageParam(params.get("stage") || ""),
    priority: normalizeLeadsWorkbenchPriorityParam(params.get("priority") || ""),
    channel: params.get("channel") || "",
    assignee: params.get("assignedToUserId") || "",
    category: params.get("category") || "",
    datePreset: params.get("datePreset") || "all",
    dateFrom: parseCalendarDateQueryParam(params.get("dateFrom") || ""),
    dateTo: parseCalendarDateQueryParam(params.get("dateTo") || ""),
    slaStatus: params.get("slaStatus") || "",
    page,
    leadId,
    openRfq: params.get("openRfq") === "1",
    sort: params.get("sort") || "created",
    dir: params.get("dir") === "asc" ? "asc" : "desc",
  };
}

/** Canonical query string for the workbench’s committed React state (shareable / reload-safe). */
export function leadsWorkbenchDesiredSearch(
  state: LeadsWorkbenchUrlState & { debouncedQ?: string },
  presetQuery?: Record<string, string>
): string {
  return buildLeadsWorkbenchSearchParams(
    { ...state, q: state.debouncedQ ?? state.q },
    presetQuery
  ).toString();
}

/** True when the address bar does not reflect committed list state (sort, filters, page, …). */
export function leadsWorkbenchSearchOutOfSync(
  addressBarSearch: string,
  state: LeadsWorkbenchUrlState & { debouncedQ?: string },
  presetQuery?: Record<string, string>
): boolean {
  const current = canonicalSearch(
    addressBarSearch.startsWith("?") ? addressBarSearch.slice(1) : addressBarSearch
  );
  const desired = canonicalSearch(leadsWorkbenchDesiredSearch(state, presetQuery));
  return current !== desired;
}

export function buildLeadsWorkbenchSearchParams(
  state: LeadsWorkbenchUrlState,
  presetQuery?: Record<string, string>
) {
  const params = new URLSearchParams();
  const defaultIntake = defaultWorkbenchIntakeKind(presetQuery);

  if (state.intakeKind !== defaultIntake) {
    params.set("intakeKind", state.intakeKind);
  }
  if (state.q) params.set("q", state.q);
  if (state.stage) params.set("stage", state.stage);
  if (state.priority) params.set("priority", state.priority);
  if (state.channel) params.set("channel", state.channel);
  if (state.assignee) params.set("assignedToUserId", state.assignee);
  if (state.category.trim()) params.set("category", state.category.trim());
  if (state.datePreset && state.datePreset !== "all") {
    params.set("datePreset", state.datePreset);
  }
  if (state.datePreset === "custom") {
    if (state.dateFrom) params.set("dateFrom", state.dateFrom);
    if (state.dateTo) params.set("dateTo", state.dateTo);
  }
  if (state.slaStatus) params.set("slaStatus", state.slaStatus);
  if (state.page > 0) params.set("page", String(state.page + 1));
  if (state.leadId) params.set("leadId", state.leadId);
  if (state.openRfq) params.set("openRfq", "1");
  if (state.sort && state.sort !== "created") params.set("sort", state.sort);
  else params.delete("sort");
  if (state.dir && state.dir !== "desc") params.set("dir", state.dir);
  else if (state.sort && state.sort !== "created") params.set("dir", state.dir);
  else params.delete("dir");

  return params;
}

/** Stable comparison so param order and encoding don't look like a new URL. */
export function canonicalSearch(qs: string): string {
  const raw = qs.startsWith("?") ? qs.slice(1) : qs;
  const params = new URLSearchParams(raw);
  return [...params.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
}

export type LeadsUrlSyncAction =
  | { type: "idle" }
  | { type: "apply-external" }
  | { type: "write" };

/**
 * Decide how the leads list should reconcile React state with the address bar.
 * A stale router.replace must not be adopted as Back/Forward — that dropped the
 * last typed search character (the bar kept the previous query forever).
 */
/** Query string from the address bar (not Next RSC searchParams after shallow updates). */
export function leadsAddressBarSearch(): string {
  if (typeof window === "undefined") return "";
  const raw = window.location.search;
  return raw.startsWith("?") ? raw.slice(1) : raw;
}

/** Client: address bar only. SSR fallback for hydration reads. */
export function leadsWorkbenchCurrentSearch(searchParamsFallback = ""): string {
  if (typeof window === "undefined") return searchParamsFallback;
  return leadsAddressBarSearch();
}

/** One-shot client read for useState initializers (avoids late searchParams overwrites). */
export function leadsWorkbenchInitialUrlState(
  presetQuery?: Record<string, string>,
  ssrFallback?: URLSearchParams
): LeadsWorkbenchUrlState {
  if (typeof window !== "undefined") {
    return parseLeadsWorkbenchSearchParams(
      new URLSearchParams(leadsAddressBarSearch()),
      presetQuery
    );
  }
  return parseLeadsWorkbenchSearchParams(
    ssrFallback ?? new URLSearchParams(),
    presetQuery
  );
}

export function writeLeadsWorkbenchUserUrl(
  pathname: string,
  state: LeadsWorkbenchUrlState & { debouncedQ?: string },
  presetQuery?: Record<string, string>
): string {
  const desired = buildLeadsWorkbenchSearchParams(
    { ...state, q: state.debouncedQ ?? state.q },
    presetQuery
  ).toString();
  pushLeadsWorkbenchHistory(pathname, desired);
  return desired;
}

export function pushLeadsWorkbenchHistory(
  pathname: string,
  desiredSearch: string
): void {
  if (typeof window === "undefined") return;
  const next = canonicalSearch(desiredSearch);
  const current = canonicalSearch(leadsAddressBarSearch());
  if (current === next) return;
  const href = desiredSearch ? `${pathname}?${desiredSearch}` : pathname;
  window.history.pushState(window.history.state, "", href);
}

/** @deprecated use pushLeadsWorkbenchHistory for filter changes (Back/Forward). */
export function replaceLeadsWorkbenchHistory(
  pathname: string,
  desiredSearch: string
): void {
  const href = desiredSearch ? `${pathname}?${desiredSearch}` : pathname;
  window.history.replaceState(window.history.state, "", href);
}

export function listFiltersFromWorkbenchState(
  state: LeadsWorkbenchUrlState & {
    debouncedQ?: string;
    intakeKind: LeadIntakeFilter;
    openRfq?: boolean;
    sort: string;
    dir: "asc" | "desc";
  },
  presetQuery?: string | Record<string, string>
): LeadsListFilters {
  const appliedRangeError =
    state.datePreset === "custom" &&
    state.dateFrom.trim() &&
    state.dateTo.trim() &&
    state.dateFrom.trim() > state.dateTo.trim()
      ? "invalid"
      : null;
  return {
    take: LEADS_PAGE_SIZE,
    skip: state.page * LEADS_PAGE_SIZE,
    intakeKind: state.intakeKind,
    q: state.debouncedQ ?? state.q,
    stage: state.stage,
    priority: state.priority,
    channel: state.channel,
    assignedToUserId: state.assignee,
    category: state.category,
    datePreset: appliedRangeError ? "all" : state.datePreset,
    dateFrom: appliedRangeError ? "" : state.dateFrom,
    dateTo: appliedRangeError ? "" : state.dateTo,
    slaStatus: state.slaStatus,
    openRfq: Boolean(state.openRfq),
    sort: state.sort,
    dir: state.dir,
    presetQuery,
    includeCounts: false,
  };
}

export function leadCountsFilterKey(
  filters: LeadsListFilters
): Omit<LeadsListFilters, "includeCounts" | "take" | "skip"> {
  const {
    includeCounts: _i,
    take: _t,
    skip: _s,
    ...rest
  } = filters;
  return rest;
}

export type LeadsListQueryClient = {
  fetchQuery: (options: {
    queryKey: readonly unknown[];
    queryFn: (ctx: { signal?: AbortSignal }) => Promise<unknown>;
    staleTime?: number;
  }) => Promise<unknown>;
};

/** Start list + stage-count requests immediately (bypasses stale cache / same query key). */
export function kickLeadsWorkbenchListFetches(
  queryClient: LeadsListQueryClient,
  listFilters: LeadsListFilters,
  isFilterKeyCurrent?: (expectedKey: string) => boolean
): void {
  const listKey = leadsKeys.list(listFilters);
  const countsKey = leadCountsFilterKey(listFilters);
  const expectedKey = serializeLeadsListFilters(listFilters);
  void queryClient.fetchQuery({
    queryKey: listKey,
    queryFn: async ({ signal }) => {
      const data = await fetchLeadsList(listFilters, signal);
      if (isFilterKeyCurrent && !isFilterKeyCurrent(expectedKey)) {
        throw new DOMException("Stale leads list filters", "AbortError");
      }
      return data;
    },
    staleTime: 0,
  });
  void queryClient.fetchQuery({
    queryKey: [...listKey, "stage-counts"],
    queryFn: async ({ signal }) => {
      const data = await fetchLeadListCounts(countsKey, signal);
      if (isFilterKeyCurrent && !isFilterKeyCurrent(expectedKey)) {
        throw new DOMException("Stale leads counts filters", "AbortError");
      }
      return data;
    },
    staleTime: 0,
  });
}

export function decideLeadsUrlSync(input: {
  currentSearch: string;
  desiredSearch: string;
  lastWrittenSearch: string;
  pendingSearch: string | null;
  /** True only for popstate / browser back-forward — not while our replace is still catching up. */
  externalNavigation?: boolean;
}): LeadsUrlSyncAction {
  const current = canonicalSearch(input.currentSearch);
  const desired = canonicalSearch(input.desiredSearch);
  const lastWritten = canonicalSearch(input.lastWrittenSearch);
  const pending =
    input.pendingSearch == null ? null : canonicalSearch(input.pendingSearch);

  if (current === desired) return { type: "idle" };

  if (pending != null) {
    if (current === pending) {
      return desired === pending ? { type: "idle" } : { type: "write" };
    }
    return { type: "write" };
  }

  if (
    input.externalNavigation &&
    pending == null &&
    current !== lastWritten &&
    desired === lastWritten
  ) {
    return { type: "apply-external" };
  }

  return { type: "write" };
}

export type LeadsListDateScopeFilters = Pick<
  LeadsListFilters,
  "datePreset" | "dateFrom" | "dateTo"
>;

export type LeadsListResponse = {
  items: LeadRow[];
  total: number;
  stageCounts: Record<string, number>;
  intakeKindCounts: {
    REQUIREMENT: number;
    JUNK: number;
    SKIPPED: number;
  };
  /** Date scope the list payload was queried with (from GET /api/leads). */
  filters: LeadsListDateScopeFilters;
  /** Distinct requirement categories for the current filter scope (not paginated). */
  categoryOptions?: string[];
};

/** Stable list-cache key — always includes datePreset so a late “all” fetch cannot match a chip filter key. */
export function serializeLeadsListFilters(filters: LeadsListFilters): string {
  const preset =
    typeof filters.presetQuery === "string"
      ? filters.presetQuery
      : filters.presetQuery
        ? JSON.stringify(
            Object.entries(filters.presetQuery).sort(([a], [b]) =>
              a.localeCompare(b)
            )
          )
        : "";
  return JSON.stringify({
    take: filters.take ?? LEADS_PAGE_SIZE,
    skip: filters.skip ?? 0,
    intakeKind: filters.intakeKind || "all",
    q: filters.q || "",
    stage: filters.stage || "",
    priority: filters.priority || "",
    channel: filters.channel || "",
    assignedToUserId: filters.assignedToUserId || "",
    category: filters.category || "",
    datePreset: filters.datePreset || "all",
    dateFrom: filters.dateFrom || "",
    dateTo: filters.dateTo || "",
    slaStatus: filters.slaStatus || "",
    openRfq: Boolean(filters.openRfq),
    sort: filters.sort || "created",
    dir: filters.dir || "desc",
    includeCounts: filters.includeCounts ?? true,
    presetQuery: preset,
  });
}

export const leadsKeys = {
  all: ["leads"] as const,
  lists: () => [...leadsKeys.all, "list"] as const,
  list: (filters: LeadsListFilters) =>
    [...leadsKeys.lists(), serializeLeadsListFilters(filters)] as const,
  details: () => [...leadsKeys.all, "detail"] as const,
  detail: (id: string, view: "drawer" | "full" = "drawer") =>
    [...leadsKeys.details(), id, view] as const,
  users: () => [...leadsKeys.all, "users"] as const,
  savedViews: () => [...leadsKeys.all, "saved-views"] as const,
};

export function buildLeadsSearchParams(filters: LeadsListFilters) {
  const params = new URLSearchParams(
    typeof filters.presetQuery === "string"
      ? filters.presetQuery
      : filters.presetQuery || {}
  );
  const take = filters.take ?? LEADS_PAGE_SIZE;
  const skip = filters.skip ?? 0;
  params.set("take", String(take));
  params.set("skip", String(skip));

  const intake = filters.intakeKind || "all";
  params.set("intakeKind", intake === "all" ? "all" : String(intake));

  if (filters.q) params.set("q", filters.q);
  else params.delete("q");
  if (filters.stage) params.set("stage", filters.stage);
  else params.delete("stage");
  if (filters.priority) params.set("priority", filters.priority);
  else params.delete("priority");
  if (filters.channel) params.set("channel", filters.channel);
  else params.delete("channel");
  if (filters.assignedToUserId)
    params.set("assignedToUserId", filters.assignedToUserId);
  else params.delete("assignedToUserId");
  if (filters.category?.trim())
    params.set("category", filters.category.trim());
  else params.delete("category");
  if (filters.datePreset && filters.datePreset !== "all")
    params.set("datePreset", filters.datePreset);
  else params.delete("datePreset");
  if (filters.datePreset === "custom") {
    if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) params.set("dateTo", filters.dateTo);
  } else {
    params.delete("dateFrom");
    params.delete("dateTo");
  }
  if (filters.slaStatus) params.set("slaStatus", filters.slaStatus);
  else params.delete("slaStatus");
  if (filters.openRfq) params.set("openRfq", "1");
  else params.delete("openRfq");
  if (filters.includeCounts === false) params.set("includeCounts", "0");
  else params.delete("includeCounts");
  const sort = filters.sort || "created";
  const dir = filters.dir || "desc";
  params.set("sort", sort);
  params.set("dir", dir);

  return params;
}

export async function fetchLeadListCounts(
  filters: Omit<LeadsListFilters, "includeCounts" | "take" | "skip">,
  signal?: AbortSignal
): Promise<Pick<LeadsListResponse, "stageCounts" | "intakeKindCounts">> {
  const params = buildLeadsSearchParams({
    ...filters,
    take: 0,
    skip: 0,
    includeCounts: true,
  });
  params.set("countsOnly", "1");
  const res = await fetch(`/api/leads?${params}`, { signal });
  if (!res.ok) {
    return {
      stageCounts: {},
      intakeKindCounts: { REQUIREMENT: 0, JUNK: 0, SKIPPED: 0 },
    };
  }
  const data = await res.json();
  return {
    stageCounts: data.stageCounts || {},
    intakeKindCounts: {
      REQUIREMENT: data.intakeKindCounts?.REQUIREMENT ?? 0,
      JUNK: data.intakeKindCounts?.JUNK ?? 0,
      SKIPPED: data.intakeKindCounts?.SKIPPED ?? 0,
    },
  };
}

export async function fetchLeadsList(
  filters: LeadsListFilters,
  signal?: AbortSignal
): Promise<LeadsListResponse> {
  const params = buildLeadsSearchParams(filters);
  const res = await fetch(`/api/leads?${params}`, { signal });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(
      typeof data.error === "string" ? data.error : "Failed to load leads"
    );
  }
  const data = await res.json();
  const apiFilters = data.filters as LeadsListDateScopeFilters | undefined;
  return {
    items: Array.isArray(data.items) ? data.items : [],
    total: typeof data.total === "number" ? data.total : 0,
    stageCounts: data.stageCounts || {},
    intakeKindCounts: {
      REQUIREMENT: data.intakeKindCounts?.REQUIREMENT ?? 0,
      JUNK: data.intakeKindCounts?.JUNK ?? 0,
      SKIPPED: data.intakeKindCounts?.SKIPPED ?? 0,
    },
    filters: {
      datePreset:
        typeof apiFilters?.datePreset === "string" ? apiFilters.datePreset : "all",
      dateFrom: typeof apiFilters?.dateFrom === "string" ? apiFilters.dateFrom : "",
      dateTo: typeof apiFilters?.dateTo === "string" ? apiFilters.dateTo : "",
    },
    categoryOptions: Array.isArray(data.categoryOptions)
      ? (data.categoryOptions as string[])
      : undefined,
  };
}

export {
  fetchLeadDetail,
  LeadDetailFetchError,
  leadDetailFetchErrorStatus,
} from "@/lib/leads/lead-detail-query";

export async function fetchLeadUsers(): Promise<LeadUser[]> {
  const res = await fetch("/api/leads/users");
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.items) ? data.items : [];
}

export async function fetchLeadSavedViews(): Promise<
  {
    id: string;
    name: string;
    filters: Record<string, unknown>;
    columns?: unknown;
  }[]
> {
  const res = await fetch("/api/leads/saved-views");
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.items) ? data.items : [];
}
