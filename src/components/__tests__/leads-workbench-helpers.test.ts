import { describe, expect, it } from "vitest";
import {
  COLUMN_CELL_CLASS,
  COLUMN_HEADER_TOOLTIPS,
  COLUMN_LABELS,
  isDatePresetFilterActive,
  LEADS_COLUMN_HEADER_MIN_WIDTH_REM,
  LEADS_TABLE_MIN_WIDTH_REM,
  leadsListFiltersActive,
  leadsTableMinWidthClass,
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

describe("leads table column layout", () => {
  it("keeps full Expected revert label and tooltip", () => {
    expect(COLUMN_LABELS.expected).toBe("Expected revert");
    expect(COLUMN_HEADER_TOOLTIPS.expected).toBe("Expected time of revert");
    expect(COLUMN_LABELS.nextFollowUp).toBe("Follow-up");
  });

  it("gives expected and follow-up columns explicit min widths (no min-w-0 squish)", () => {
    expect(COLUMN_CELL_CLASS.expected).toContain("lg:min-w-[8.75rem]");
    expect(COLUMN_CELL_CLASS.expected).not.toContain("min-w-0");
    expect(COLUMN_CELL_CLASS.nextFollowUp).toContain("md:min-w-[6.25rem]");
    expect(COLUMN_CELL_CLASS.nextFollowUp).not.toContain("min-w-0");
  });

  it("exports table min-width class in sync with LEADS_TABLE_MIN_WIDTH_REM", () => {
    expect(leadsTableMinWidthClass).toBe(
      `min-w-[${LEADS_TABLE_MIN_WIDTH_REM}rem]`
    );
    expect(LEADS_COLUMN_HEADER_MIN_WIDTH_REM.expected).toBeGreaterThanOrEqual(
      8.5
    );
    expect(LEADS_COLUMN_HEADER_MIN_WIDTH_REM.nextFollowUp).toBeGreaterThanOrEqual(
      6
    );
  });
});