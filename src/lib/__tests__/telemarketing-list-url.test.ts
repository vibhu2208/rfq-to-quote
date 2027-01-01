/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from "vitest";
import {
  buildTelemarketingListCommittedSearch,
  parseTelemarketingListUrlState,
  patchTelemarketingListUrlPage,
  shouldResetTelemarketingPageOnListQueryChange,
  telemarketingListUrlParamsFromFilters,
  telemarketingPageFromLocation,
  telemarketingPageFromSearchParams,
} from "@/lib/telemarketing/list-url";

describe("telemarketing list url page", () => {
  it("reads 1-based page from search params", () => {
    const params = new URLSearchParams("page=35");
    expect(telemarketingPageFromSearchParams(params)).toBe(35);
  });

  it("patches page into the query string", () => {
    const params = new URLSearchParams("q=test&page=999");
    patchTelemarketingListUrlPage(params, 61);
    expect(params.get("page")).toBe("61");
    patchTelemarketingListUrlPage(params, 1);
    expect(params.has("page")).toBe(false);
  });

  it("does not use fallbackParams in the browser (reads window.location)", () => {
    window.history.replaceState(window.history.state, "", "/telemarketing");
    const fallback = new URLSearchParams("page=2");
    expect(telemarketingPageFromLocation(fallback)).toBe(1);
    expect(telemarketingPageFromSearchParams(fallback)).toBe(2);
  });

  it("falls back invalid or non-positive ?page= to page 1", () => {
    expect(
      telemarketingPageFromSearchParams(new URLSearchParams("page=-3"))
    ).toBe(1);
    expect(
      telemarketingPageFromSearchParams(new URLSearchParams("page=abc"))
    ).toBe(1);
    expect(telemarketingPageFromSearchParams(new URLSearchParams())).toBe(1);
  });

  const defaultFilters = {
    view: "active" as const,
    status: "ALL",
    source: "ALL",
    assignee: "ALL",
    districtTag: "ALL",
    boardTag: "ALL",
    otherTag: "ALL",
  };

  it("buildCommittedSearch omits page=1 and keeps q", () => {
    expect(
      buildTelemarketingListCommittedSearch({ q: " acme ", page: 1, ...defaultFilters })
    ).toBe("q=acme");
    expect(
      buildTelemarketingListCommittedSearch({ q: "", page: 3, ...defaultFilters })
    ).toBe("page=3");
  });

  it("keeps q when patching page for pagination", () => {
    const params = new URLSearchParams("q=acme");
    patchTelemarketingListUrlPage(params, 2);
    expect(params.toString()).toBe("q=acme&page=2");
    expect(telemarketingPageFromSearchParams(params)).toBe(2);
  });
});

describe("shouldResetTelemarketingPageOnListQueryChange", () => {
  it("is false when only the URL page changes (same list filters)", () => {
    const filters = "sort=desc&sortBy=createdAt&take=50&view=active";
    expect(
      shouldResetTelemarketingPageOnListQueryChange(filters, filters)
    ).toBe(false);
  });

  it("is true when filters or sort change", () => {
    const before = "sort=desc&sortBy=createdAt&take=50&view=active";
    const afterStatus = "sort=desc&sortBy=createdAt&status=NEW&take=50&view=active";
    expect(
      shouldResetTelemarketingPageOnListQueryChange(before, afterStatus)
    ).toBe(true);
  });
});

describe("telemarketing list url filter round-trip", () => {
  it("parse and serialize preserves active filters", () => {
    const params = telemarketingListUrlParamsFromFilters({
      q: "wire",
      view: "archived",
      status: "CONNECTED",
      source: "IMPORTED",
      assignee: "UNASSIGNED",
      districtTag: "north",
      boardTag: "ALL",
      otherTag: "qa-tag-1",
      page: 4,
    });
    const parsed = parseTelemarketingListUrlState(params);
    expect(parsed).toMatchObject({
      q: "wire",
      view: "archived",
      status: "CONNECTED",
      source: "IMPORTED",
      assignee: "UNASSIGNED",
      districtTag: "north",
      boardTag: "ALL",
      otherTag: "qa-tag-1",
      page: 4,
    });
    expect(buildTelemarketingListCommittedSearch(parsed)).toBe(params.toString());
  });

  it("omits default filter values from the URL", () => {
    const params = telemarketingListUrlParamsFromFilters({
      q: "",
      view: "active",
      source: "ALL",
      assignee: "ALL",
      districtTag: "ALL",
      boardTag: "ALL",
      otherTag: "ALL",
      page: 1,
    });
    expect(params.toString()).toBe("");
  });
});