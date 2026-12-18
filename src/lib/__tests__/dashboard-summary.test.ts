import { describe, expect, it } from "vitest";
import {
  assertFollowUpKpiInvariant,
  dashboardStageDistributionRows,
  wonThisMonthKpiHint,
} from "@/lib/dashboard/summary";
import { dashboardDrilldowns } from "@/lib/dashboard-links";
import { dashboardFollowUpKpisFromStatusCounts } from "@/lib/leads/follow-ups";

describe("dashboardFollowUpKpisFromStatusCounts", () => {
  it("counts pending as PENDING ∪ OVERDUE like /leads/follow-ups scope=pending", () => {
    expect(
      dashboardFollowUpKpisFromStatusCounts({ PENDING: 3, OVERDUE: 10 })
    ).toEqual({ pending: 13, overdue: 10 });
  });

  it("includes PENDING rows past due in overdue without double-counting pending", () => {
    expect(
      dashboardFollowUpKpisFromStatusCounts(
        { PENDING: 5, OVERDUE: 10 },
        2
      )
    ).toEqual({ pending: 15, overdue: 12 });
    expect(
      dashboardFollowUpKpisFromStatusCounts(
        { PENDING: 4, OVERDUE: 0 },
        4
      )
    ).toEqual({ pending: 4, overdue: 4 });
    expect(
      dashboardFollowUpKpisFromStatusCounts(
        { PENDING: 4, OVERDUE: 0 },
        0
      )
    ).toEqual({ pending: 4, overdue: 0 });
  });

  it("keeps overdue <= pending for every status split", () => {
    const cases = [
      { counts: { PENDING: 0, OVERDUE: 0 }, pendingPastDue: 0 },
      { counts: { PENDING: 5, OVERDUE: 0 }, pendingPastDue: 0 },
      { counts: { PENDING: 5, OVERDUE: 0 }, pendingPastDue: 3 },
      { counts: { PENDING: 0, OVERDUE: 2 }, pendingPastDue: 0 },
      { counts: { PENDING: 3, OVERDUE: 10 }, pendingPastDue: 1 },
    ] as const;
    for (const { counts, pendingPastDue } of cases) {
      const kpis = dashboardFollowUpKpisFromStatusCounts(
        counts,
        pendingPastDue
      );
      expect(kpis.overdue).toBeLessThanOrEqual(kpis.pending);
      assertFollowUpKpiInvariant(kpis.pending, kpis.overdue);
    }
  });
});

describe("wonThisMonthKpiHint", () => {
  it("names the denominator as quotes created this month", () => {
    expect(
      wonThisMonthKpiHint({ wonThisMonthCount: 0, quotesCreatedThisMonth: 120 })
    ).toBe("0% of 120 quotes created this month");
    expect(
      wonThisMonthKpiHint({ wonThisMonthCount: 6, quotesCreatedThisMonth: 24 })
    ).toBe("25% of 24 quotes created this month");
    expect(
      wonThisMonthKpiHint({ wonThisMonthCount: 0, quotesCreatedThisMonth: 0 })
    ).toBe("No quotes created this month");
  });
});

describe("dashboardStageDistributionRows", () => {
  it("labels DEAL_LOST as Deal lost and wires stage query params", () => {
    const dealLost = dashboardStageDistributionRows().find(
      (row) => row.stage === "DEAL_LOST"
    );
    expect(dealLost?.label).toBe("Deal lost");
    expect(dealLost?.href).toBe(
      "/leads?intakeKind=REQUIREMENT&stage=DEAL_LOST"
    );
  });

  it("uses distinct labels for Quote sent vs Negotiation", () => {
    const rows = dashboardStageDistributionRows();
    const quoteSent = rows.find((row) => row.stage === "QUOTE_SENT");
    const negotiation = rows.find((row) => row.stage === "NEGOTIATION");
    expect(quoteSent?.label).toBe("Quote sent");
    expect(negotiation?.label).toBe("Negotiation");
    expect(quoteSent?.label).not.toBe(negotiation?.label);
  });
});

describe("dashboardDrilldowns follow-up links", () => {
  it("opens follow-ups list on pending and overdue scopes", () => {
    const links = dashboardDrilldowns();
    expect(links.followUpsPending).toBe("/leads/follow-ups?scope=pending");
    expect(links.followUpsOverdue).toBe("/leads/follow-ups?scope=overdue");
  });
});