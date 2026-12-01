import { describe, expect, it } from "vitest";
import { slaLabel } from "@/components/leads/leads-workbench-helpers";
import type { LeadRow } from "@/components/leads/types";

function row(partial: Partial<LeadRow>): LeadRow {
  return {
    id: "1",
    leadNumber: "L-1",
    channel: "EMAIL",
    subject: "",
    rawText: "",
    customerName: "",
    customerCompany: "",
    customerEmail: "",
    customerPhone: "",
    category: "",
    parsedCategory: null,
    leadStage: "NEW_LEAD",
    priority: "MEDIUM",
    intakeKind: "REQUIREMENT",
    junkReason: "",
    stageDetail: "",
    expectedValue: null,
    expectedClosureAt: null,
    nextFollowUpAt: null,
    slaDueAt: null,
    slaBreachedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    assignedTo: null,
    quotes: [],
    activities: [],
    _count: { quotes: 0, messages: 0, followUps: 0, attachments: 0 },
    ...partial,
  };
}

describe("slaLabel", () => {
  it("returns dash when no SLA due date", () => {
    expect(slaLabel(row({ slaDueAt: null }))).toBe("—");
  });

  it("shows On track when deadline is in the future (pre-quote only)", () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    expect(
      slaLabel(
        row({
          leadStage: "NEW_LEAD",
          slaDueAt: future,
        })
      )
    ).toBe("On track");
  });

  it("hides Overdue on closed-won leads", () => {
    const past = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    expect(
      slaLabel(
        row({
          slaDueAt: past,
          leadStage: "CLOSED_WON",
        })
      )
    ).toBe("—");
  });

  it("shows Overdue only for pre-quote stages without any quote", () => {
    const past = new Date(Date.now() - 60 * 1000).toISOString();
    expect(slaLabel(row({ slaDueAt: past, leadStage: "NEW_LEAD" }))).toBe(
      "Overdue"
    );
  });

  it("shows dash for Quote sent even when slaDueAt is past", () => {
    const past = new Date(Date.now() - 60 * 1000).toISOString();
    expect(
      slaLabel(row({ slaDueAt: past, leadStage: "QUOTE_SENT" }))
    ).toBe("—");
  });

  it("shows dash when a draft quote exists", () => {
    const past = new Date(Date.now() - 60 * 1000).toISOString();
    expect(
      slaLabel(
        row({
          slaDueAt: past,
          leadStage: "NEW_LEAD",
          quotes: [
            {
              id: "q1",
              quoteNumber: "Q-1",
              status: "DRAFT",
              grandTotal: 0,
              version: 1,
              createdAt: new Date().toISOString(),
            },
          ],
        })
      )
    ).toBe("—");
  });

  it("shows dash for Disqualified", () => {
    const past = new Date(Date.now() - 60 * 1000).toISOString();
    expect(
      slaLabel(row({ slaDueAt: past, leadStage: "DISQUALIFIED" }))
    ).toBe("—");
  });
});