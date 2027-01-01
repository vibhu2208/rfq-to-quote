import { describe, expect, it } from "vitest";
import {
  COLUMN_CELL_CLASS,
  COLUMN_HEADER_TOOLTIPS,
  COLUMN_LABELS,
  isDatePresetFilterActive,
  LEADS_COLUMN_HEADER_MIN_WIDTH_REM,
  leadColumnHeaderLabelClass,
  LEADS_TABLE_MIN_WIDTH_REM,
  leadOwnerInitials,
  leadOwnerLabel,
  leadOwnerOptions,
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

  it("uses fixed rem widths for expected and follow-up (table-fixed ignores min-width alone)", () => {
    expect(COLUMN_CELL_CLASS.expected).toBe(
      "hidden overflow-hidden lg:table-cell lg:w-[9.5rem] lg:min-w-[9.5rem]"
    );
    expect(COLUMN_CELL_CLASS.expected).not.toContain("%");
    expect(COLUMN_CELL_CLASS.nextFollowUp).toBe(
      "hidden overflow-hidden md:table-cell md:w-[7.25rem] md:min-w-[7.25rem]"
    );
    expect(COLUMN_CELL_CLASS.nextFollowUp).not.toContain("%");
    expect(COLUMN_CELL_CLASS.assignedTo).toContain("md:table-cell");
  });

  it("exports table min-width class in sync with LEADS_TABLE_MIN_WIDTH_REM", () => {
    expect(LEADS_TABLE_MIN_WIDTH_REM).toBe(80);
    expect(leadsTableMinWidthClass).toBe(
      `min-w-[${LEADS_TABLE_MIN_WIDTH_REM}rem]`
    );
    expect(LEADS_COLUMN_HEADER_MIN_WIDTH_REM.expected).toBe(9.5);
    expect(LEADS_COLUMN_HEADER_MIN_WIDTH_REM.nextFollowUp).toBe(7.25);
  });

  it("wraps Expected revert and Follow-up header labels", () => {
    expect(leadColumnHeaderLabelClass("expected")).toContain("whitespace-normal");
    expect(leadColumnHeaderLabelClass("nextFollowUp")).toContain("break-words");
    expect(leadColumnHeaderLabelClass("stage")).toContain("truncate");
  });
});

describe("lead owner options", () => {
  it("falls back to email and Unassigned", () => {
    expect(leadOwnerLabel({ name: "Riya", email: "riya@example.com" })).toBe(
      "Riya"
    );
    expect(leadOwnerLabel({ name: "  ", email: "riya@example.com" })).toBe(
      "riya@example.com"
    );
    expect(leadOwnerLabel(null)).toBe("Unassigned");
    expect(leadOwnerInitials({ name: "Riya Shah", email: "riya@example.com" })).toBe(
      "RS"
    );
    expect(leadOwnerInitials(null)).toBe("");
  });

  it("keeps the current owner in the option list", () => {
    const users = [{ id: "u1", name: "Asha", email: "asha@example.com" }];
    const current = { id: "u2", name: "Old owner", email: "old@example.com" };
    expect(leadOwnerOptions(users, current).map((user) => user.id)).toEqual([
      "u2",
      "u1",
    ]);
    expect(leadOwnerOptions(users, users[0])).toEqual(users);
  });
});