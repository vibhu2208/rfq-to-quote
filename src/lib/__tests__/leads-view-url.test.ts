import { describe, expect, it } from "vitest";
import {
  buildLeadsWorkbenchSearchParamsAfterSavedView,
  buildPipelineFiltersSearchParams,
  leadsPipelineViewPathFromSearchParams,
  leadsTableViewPathFromSearchParams,
  leadsWorkbenchPatchForSavedView,
  parsePipelineFiltersFromSearchParams,
} from "@/lib/leads/leads-view-url";
import type { LeadsWorkbenchUrlState } from "@/lib/leads/query";

const emptyWorkbench: LeadsWorkbenchUrlState = {
  intakeKind: "all",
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
  page: 0,
  leadId: null,
  sort: "created",
  dir: "desc",
};

describe("pipeline filter URL round-trip", () => {
  it("parses and serializes q and priority", () => {
    const parsed = parsePipelineFiltersFromSearchParams(
      new URLSearchParams("q=acme&priority=HOT&page=3")
    );
    expect(parsed).toEqual({
      query: "acme",
      priority: "HOT",
      assignee: "",
      stage: "",
      channel: "",
      category: "",
    });

    const params = buildPipelineFiltersSearchParams(parsed);
    expect(params.toString()).toBe("q=acme&priority=HOT");

    expect(parsePipelineFiltersFromSearchParams(params)).toEqual(parsed);
  });

  it("omits empty search and default priority", () => {
    expect(
      buildPipelineFiltersSearchParams({
        query: "",
        priority: "",
        assignee: "",
        stage: "",
        channel: "",
        category: "",
      }).toString()
    ).toBe("");
    expect(
      buildPipelineFiltersSearchParams({
        query: "  ",
        priority: "",
        assignee: "",
        stage: "",
        channel: "",
        category: "",
      }).toString()
    ).toBe("");
    expect(
      parsePipelineFiltersFromSearchParams(
        new URLSearchParams("priority=INVALID&q=x")
      )
    ).toEqual({
      query: "x",
      priority: "",
      assignee: "",
      stage: "",
      channel: "",
      category: "",
    });
  });
});

describe("leads table ↔ pipeline view switch URLs", () => {
  it("carries q and priority to pipeline and back to table", () => {
    const tableParams = new URLSearchParams(
      "q=cameras&priority=HIGH&page=2&sort=updated&dir=desc"
    );
    expect(leadsPipelineViewPathFromSearchParams(tableParams)).toBe(
      "/leads/pipeline?q=cameras&priority=HIGH"
    );

    const pipelineParams = new URLSearchParams("q=cameras&priority=HIGH");
    expect(leadsTableViewPathFromSearchParams(pipelineParams)).toBe(
      "/leads?q=cameras&priority=HIGH"
    );
  });

  it("uses bare paths when no shared filters are active", () => {
    expect(
      leadsPipelineViewPathFromSearchParams(
        new URLSearchParams("page=2&sort=updated")
      )
    ).toBe("/leads/pipeline");
    expect(leadsTableViewPathFromSearchParams(new URLSearchParams())).toBe(
      "/leads"
    );
  });
});

describe("saved view selection pagination", () => {
  it("resets page to the first page in workbench URL state", () => {
    const patch = leadsWorkbenchPatchForSavedView({
      q: "tier-1",
      priority: "HOT",
    });
    expect(patch.page).toBe(0);

    const params = buildLeadsWorkbenchSearchParamsAfterSavedView(
      { ...emptyWorkbench, page: 1, sort: "updated", dir: "desc" },
      { q: "tier-1", priority: "HOT" }
    );
    expect(params.get("page")).toBeNull();
    expect(params.get("q")).toBe("tier-1");
    expect(params.get("priority")).toBe("HOT");
    expect(params.get("sort")).toBe("updated");
  });
});