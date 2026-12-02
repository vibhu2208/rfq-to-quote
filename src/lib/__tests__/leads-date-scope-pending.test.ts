import { describe, expect, it } from "vitest";
import {
  leadsDateFilterPending,
  leadsListDateScopeMatchesFilters,
} from "@/lib/leads/date-scope-pending";

describe("leadsDateFilterPending", () => {
  it("shows pending when chip scope differs from displayed data", () => {
    expect(
      leadsDateFilterPending("last7||", "all||", "last7||")
    ).toBe(true);
  });

  it("clears when displayed scope matches pending selection", () => {
    expect(
      leadsDateFilterPending("last7||", "last7||", "last7||", {
        scopeLoading: false,
        listMatchesSelection: true,
      })
    ).toBe(false);
  });

  it("is pending immediately after click before displayed scope updates", () => {
    expect(leadsDateFilterPending("today||", "all||", "today||")).toBe(true);
  });

  it("stays pending when re-selecting All time while stale list is still loading", () => {
    expect(
      leadsDateFilterPending("all||", "all||", "all||", {
        scopeLoading: true,
        listMatchesSelection: false,
      })
    ).toBe(true);
  });

  it("stays pending when selected and displayed keys match but payload is stale", () => {
    expect(
      leadsDateFilterPending(null, "all||", "all||", {
        scopeLoading: true,
        listMatchesSelection: false,
      })
    ).toBe(true);
  });
});

describe("leadsListDateScopeMatchesFilters", () => {
  it("matches when API filters reflect the active list request", () => {
    expect(
      leadsListDateScopeMatchesFilters(
        { datePreset: "last7", dateFrom: "", dateTo: "" },
        { datePreset: "last7", dateFrom: "", dateTo: "" }
      )
    ).toBe(true);
  });

  it("rejects stale list payload while filters already moved to a new chip", () => {
    expect(
      leadsListDateScopeMatchesFilters(
        { datePreset: "all", dateFrom: "", dateTo: "" },
        { datePreset: "last7", dateFrom: "", dateTo: "" }
      )
    ).toBe(false);
  });
});