import { parseProductsPageParam } from "@/lib/products-list-url";
import { TELEMARKETING_CALL_STATUSES } from "@/lib/telemarketing/constants";

const TELEMARKETING_STATUS_SET = new Set<string>(TELEMARKETING_CALL_STATUSES);

export function telemarketingAddressBarSearch(): string {
  if (typeof window === "undefined") return "";
  const raw = window.location.search;
  return raw.startsWith("?") ? raw.slice(1) : raw;
}

export function telemarketingListUrlPath(params: URLSearchParams): string {
  const qs = params.toString();
  return qs ? `/telemarketing?${qs}` : "/telemarketing";
}

/** 1-based page index from `?page=` (defaults to 1; invalid / non-positive → 1). */
export function telemarketingPageFromSearchParams(
  params: URLSearchParams
): number {
  return parseProductsPageParam(params.get("page"));
}

export function telemarketingPageFromLocation(
  fallbackParams?: URLSearchParams
): number {
  if (typeof window !== "undefined") {
    return telemarketingPageFromSearchParams(
      new URLSearchParams(telemarketingAddressBarSearch())
    );
  }
  return telemarketingPageFromSearchParams(
    fallbackParams ?? new URLSearchParams()
  );
}

export function patchTelemarketingListUrlPage(
  params: URLSearchParams,
  pageOneBased: number
): void {
  if (pageOneBased <= 1) params.delete("page");
  else params.set("page", String(pageOneBased));
}

export function shouldResetTelemarketingPageOnSearch(
  previousDebounced: string,
  nextDebounced: string
): boolean {
  return previousDebounced !== nextDebounced;
}

/** True when list/API query inputs changed (filters, sort, view) — page should reset. */
export function shouldResetTelemarketingPageOnListQueryChange(
  previousListQueryBase: string,
  nextListQueryBase: string
): boolean {
  return previousListQueryBase !== nextListQueryBase;
}

export type TelemarketingListUrlFilters = {
  q: string;
  view: "active" | "archived";
  status: string;
  source: string;
  assignee: string;
  districtTag: string;
  boardTag: string;
  otherTag: string;
  page: number;
};

function parseTelemarketingViewParam(raw: string | null): "active" | "archived" {
  return raw === "archived" ? "archived" : "active";
}

function parseTelemarketingSourceParam(raw: string | null): string {
  if (raw === "MANUAL" || raw === "IMPORTED") return raw;
  return "ALL";
}

function parseTelemarketingAssigneeParam(raw: string | null): string {
  if (!raw) return "ALL";
  if (raw === "unassigned") return "UNASSIGNED";
  return raw;
}

function parseTelemarketingStatusParam(raw: string | null): string {
  if (!raw) return "ALL";
  const upper = raw.toUpperCase();
  return TELEMARKETING_STATUS_SET.has(upper) ? upper : "ALL";
}

export function parseTelemarketingListUrlState(
  params: URLSearchParams
): TelemarketingListUrlFilters {
  const district = params.get("district")?.trim();
  const board = params.get("board")?.trim();
  const tag = params.get("tag")?.trim();
  return {
    q: params.get("q") || "",
    view: parseTelemarketingViewParam(params.get("view")),
    status: parseTelemarketingStatusParam(params.get("status")),
    source: parseTelemarketingSourceParam(params.get("source")),
    assignee: parseTelemarketingAssigneeParam(params.get("assignee")),
    districtTag: district || "ALL",
    boardTag: board || "ALL",
    otherTag: tag || "ALL",
    page: telemarketingPageFromSearchParams(params),
  };
}

export function telemarketingListUrlParamsFromFilters(
  input: Omit<TelemarketingListUrlFilters, "page"> & { page: number }
): URLSearchParams {
  const params = new URLSearchParams();
  const trimmedQ = input.q.trim();
  if (trimmedQ) params.set("q", trimmedQ);
  if (input.view === "archived") params.set("view", "archived");
  if (input.status !== "ALL" && TELEMARKETING_STATUS_SET.has(input.status)) {
    params.set("status", input.status);
  }
  if (input.source === "MANUAL" || input.source === "IMPORTED") {
    params.set("source", input.source);
  }
  if (input.assignee === "UNASSIGNED") params.set("assignee", "unassigned");
  else if (input.assignee !== "ALL") params.set("assignee", input.assignee);
  if (input.districtTag !== "ALL") params.set("district", input.districtTag);
  if (input.boardTag !== "ALL") params.set("board", input.boardTag);
  if (input.otherTag !== "ALL") params.set("tag", input.otherTag);
  patchTelemarketingListUrlPage(params, input.page);
  return params;
}

export function buildTelemarketingListCommittedSearch(
  input: TelemarketingListUrlFilters
): string {
  return telemarketingListUrlParamsFromFilters(input).toString();
}