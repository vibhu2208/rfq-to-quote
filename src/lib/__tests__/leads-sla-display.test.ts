import { describe, expect, it } from "vitest";
import { leadSlaDisplayLabel } from "@/lib/leads/sla-display";

describe("leadSlaDisplayLabel", () => {
  it("returns dash when no SLA due date", () => {
    expect(
      leadSlaDisplayLabel({ slaDueAt: null, leadStage: "NEW_LEAD" })
    ).toBe("—");
  });

  it("shows On track when deadline is in the future", () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    expect(
      leadSlaDisplayLabel({
        slaDueAt: future,
        leadStage: "QUALIFIED",
      })
    ).toBe("On track");
  });

  it("shows Overdue only after the deadline passes for open leads", () => {
    const past = new Date(Date.now() - 60 * 1000).toISOString();
    expect(
      leadSlaDisplayLabel({
        slaDueAt: past,
        leadStage: "CONTACTED",
      })
    ).toBe("Overdue");
  });

  it("does not show Overdue on terminal stages even when sla is past", () => {
    const past = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    expect(
      leadSlaDisplayLabel({
        slaDueAt: past,
        leadStage: "CLOSED_WON",
      })
    ).toBe("—");
  });

  it("hides SLA for junk intake", () => {
    const past = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    expect(
      leadSlaDisplayLabel({
        slaDueAt: past,
        leadStage: "NEW_LEAD",
        intakeKind: "JUNK",
      })
    ).toBe("—");
  });
});