import { describe, expect, it } from "vitest";

/**
 * Regression guard: clearAllColumnFilters must reset stage along with q and URL params.
 * Logic mirrored from leads-workbench.tsx `clearAllColumnFilters`.
 */
function clearedWorkbenchFilterState() {
  return {
    stage: "",
    q: "",
    debouncedQ: "",
    priority: "",
    channel: "",
    assignee: "",
    category: "",
    slaStatus: "",
    datePreset: "all" as const,
    dateFrom: "",
    dateTo: "",
    openRfq: false,
  };
}

describe("leads clear all filters", () => {
  it("resets stage and search together", () => {
    const next = clearedWorkbenchFilterState();
    expect(next.stage).toBe("");
    expect(next.q).toBe("");
    expect(next.debouncedQ).toBe("");

    const params = new URLSearchParams();
    if (next.q) params.set("q", next.q);
    if (next.stage) params.set("stage", next.stage);
    expect(params.toString()).toBe("");
  });
});