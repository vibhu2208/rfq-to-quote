import { describe, expect, it } from "vitest";
import {
  isDatePresetFilterActive,
  leadsListFiltersActive,
} from "@/components/leads/leads-workbench-helpers";

describe("leadsListFiltersActive", () => {
  const base = {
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
    openRfq: false,
  };

  it("is false with default filters", () => {
    expect(leadsListFiltersActive(base)).toBe(false);
  });

  it("detects search and toolbar filters", () => {
    expect(leadsListFiltersActive({ ...base, q: "acme" })).toBe(true);
    expect(leadsListFiltersActive({ ...base, stage: "QUOTED" })).toBe(true);
    expect(leadsListFiltersActive({ ...base, openRfq: true })).toBe(true);
    expect(
      leadsListFiltersActive({
        ...base,
        datePreset: "custom",
        dateFrom: "2026-01-01",
      })
    ).toBe(true);
  });

  it("ignores custom date preset until bounds are set", () => {
    expect(leadsListFiltersActive({ ...base, datePreset: "custom" })).toBe(
      false
    );
    expect(isDatePresetFilterActive("custom")).toBe(false);
  });
});