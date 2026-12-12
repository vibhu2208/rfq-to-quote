import { describe, expect, it } from "vitest";
import type { LeadRow } from "@/components/leads/types";
import {
  isSeededNextFollowUpOverdue,
  leadDrawerDetailQueryOptions,
  leadListRowToDrawerDetail,
} from "@/lib/leads/drawer-seed";
import { leadsKeys } from "@/lib/leads/query";

function minimalLeadRow(overrides: Partial<LeadRow> = {}): LeadRow {
  return {
    id: "lead-1",
    leadNumber: "L-2026-00083",
    channel: "WHATSAPP",
    subject: "Test subject",
    rawText: "Requirement text",
    customerName: "Ada",
    customerCompany: "Acme",
    customerEmail: "ada@acme.test",
    customerPhone: "+919876543210",
    category: "IT",
    parsedCategory: null,
    leadStage: "QUALIFIED",
    priority: "MEDIUM",
    intakeKind: "REQUIREMENT",
    junkReason: null,
    expectedValue: null,
    expectedClosureAt: null,
    nextFollowUpAt: "2020-01-01T10:00:00.000Z",
    stageDetail: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    assignedTo: null,
    quotes: [],
    activities: [],
    ...overrides,
  };
}

describe("leadDrawerDetailQueryOptions", () => {
  it("uses placeholderData (not initialData) so drawer fetch is not suppressed", () => {
    const placeholder = leadListRowToDrawerDetail(minimalLeadRow());
    const options = leadDrawerDetailQueryOptions("lead-1", { placeholderData: placeholder });

    expect(options.queryKey).toEqual(leadsKeys.detail("lead-1", "drawer"));
    expect(options.placeholderData).toBe(placeholder);
    expect("initialData" in options).toBe(false);
    expect("initialDataUpdatedAt" in options).toBe(false);
  });
});

describe("isSeededNextFollowUpOverdue", () => {
  it("marks past nextFollowUpAt as overdue", () => {
    const now = new Date("2026-06-01T12:00:00.000Z");
    expect(
      isSeededNextFollowUpOverdue("2020-01-01T10:00:00.000Z", now)
    ).toBe(true);
    expect(
      isSeededNextFollowUpOverdue("2027-01-01T10:00:00.000Z", now)
    ).toBe(false);
    expect(isSeededNextFollowUpOverdue(null, now)).toBe(false);
  });
});