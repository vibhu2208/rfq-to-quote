import { describe, expect, it } from "vitest";
import {
  LEADS_PAGE_SIZE,
  buildLeadsWorkbenchSearchParams,
  clampLeadsPageIndex,
  leadsListPageUrlNeedsNormalize,
  leadsWorkbenchPageOutOfSyncWithUrl,
  leadsWorkbenchUrlPageClamp,
  parseLeadsPageParam,
} from "@/lib/leads/query";

describe("parseLeadsPageParam", () => {
  it("reads 1-based ?page= into a 0-based index", () => {
    expect(parseLeadsPageParam(null)).toBe(0);
    expect(parseLeadsPageParam("0")).toBe(0);
    expect(parseLeadsPageParam("1")).toBe(0);
    expect(parseLeadsPageParam("2")).toBe(1);
    expect(parseLeadsPageParam("2.7")).toBe(1);
    expect(parseLeadsPageParam("x")).toBe(0);
  });
});

describe("clampLeadsPageIndex", () => {
  it("clamps out-of-range pages against total rows", () => {
    const total = 42;
    expect(clampLeadsPageIndex(1, total, LEADS_PAGE_SIZE)).toBe(0);
    expect(clampLeadsPageIndex(99, total, LEADS_PAGE_SIZE)).toBe(0);
    expect(clampLeadsPageIndex(0, total, LEADS_PAGE_SIZE)).toBe(0);
  });

  it("keeps a valid later page when total spans multiple pages", () => {
    const total = 120;
    expect(clampLeadsPageIndex(1, total, LEADS_PAGE_SIZE)).toBe(1);
  });
});

describe("leadsListPageUrlNeedsNormalize", () => {
  it("rewrites invalid, page=1, and out-of-range ?page= values", () => {
    expect(leadsListPageUrlNeedsNormalize("abc", 138, LEADS_PAGE_SIZE)).toBe(true);
    expect(leadsListPageUrlNeedsNormalize("1", 138, LEADS_PAGE_SIZE)).toBe(true);
    expect(leadsListPageUrlNeedsNormalize("999", 138, LEADS_PAGE_SIZE)).toBe(true);
    expect(leadsListPageUrlNeedsNormalize("3", 138, LEADS_PAGE_SIZE)).toBe(false);
    expect(leadsListPageUrlNeedsNormalize(null, 138, LEADS_PAGE_SIZE)).toBe(false);
  });
});

describe("leadsWorkbenchUrlPageClamp", () => {
  it("returns clamped index for stale high ?page= values (138 rows → page 3)", () => {
    expect(leadsWorkbenchUrlPageClamp("999", 138, LEADS_PAGE_SIZE)).toBe(2);
    expect(leadsWorkbenchUrlPageClamp("3", 138, LEADS_PAGE_SIZE)).toBeNull();
  });
});

describe("leadsWorkbenchPageOutOfSyncWithUrl", () => {
  it("detects when list state page index is not reflected in the URL", () => {
    expect(leadsWorkbenchPageOutOfSyncWithUrl(1, null, 200, LEADS_PAGE_SIZE)).toBe(
      true
    );
    expect(leadsWorkbenchPageOutOfSyncWithUrl(0, null, 200, LEADS_PAGE_SIZE)).toBe(
      false
    );
    expect(leadsWorkbenchPageOutOfSyncWithUrl(1, "2", 200, LEADS_PAGE_SIZE)).toBe(
      false
    );
  });
});

describe("buildLeadsWorkbenchSearchParams page", () => {
  const base = {
    intakeKind: "REQUIREMENT" as const,
    q: "",
    stage: "",
    priority: "",
    channel: "",
    assignee: "",
    category: "",
    datePreset: "all",
    dateFrom: "",
    dateTo: "",
    slaStatus: "",
    leadId: null,
    sort: "created",
    dir: "desc" as const,
  };

  it("omits page on the first page and writes 1-based ?page= for later pages", () => {
    expect(buildLeadsWorkbenchSearchParams({ ...base, page: 0 }).get("page")).toBe(
      null
    );
    expect(buildLeadsWorkbenchSearchParams({ ...base, page: 1 }).get("page")).toBe(
      "2"
    );
  });
});