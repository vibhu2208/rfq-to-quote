import { describe, expect, it } from "vitest";
import { dashboardNewQuotesWeekStart, sumStatusCounts } from "@/lib/dashboard/page-data";
import { startOfDay, subDays } from "date-fns";
import {
  dashboardLeadKpiFilters,
  leadsWorkbenchDefaultIntakeKind,
} from "@/lib/dashboard/lead-kpi-scope";
import { buildLeadWhere } from "@/lib/leads/filters";
import { vendorDirectoryWhereClause } from "@/lib/vendor-ledger-head";

describe("dashboardNewQuotesWeekStart", () => {
  it("uses 7 inclusive calendar days ending today (Last 7 days preset)", () => {
    const now = new Date("2026-12-18T15:30:00");
    const weekStart = dashboardNewQuotesWeekStart(now);
    expect(weekStart).toEqual(startOfDay(subDays(now, 6)));
    expect(weekStart.getTime()).toBe(new Date("2026-12-12T00:00:00").getTime());
  });
});

describe("sumStatusCounts", () => {
  it("sums counts for the requested statuses", () => {
    const statusCount = { DRAFT: 2, SENT: 3, VIEWED: 1, ACCEPTED: 4 };
    expect(sumStatusCounts(statusCount, ["SENT", "VIEWED"])).toBe(4);
    expect(sumStatusCounts(statusCount, ["ACCEPTED"])).toBe(4);
    expect(sumStatusCounts(statusCount, ["CLOSED"])).toBe(0);
  });
});

describe("dashboard KPI scope", () => {
  it("scopes lead stage counts to requirements like the default /leads workbench", () => {
    expect(leadsWorkbenchDefaultIntakeKind()).toBe("REQUIREMENT");
    expect(dashboardLeadKpiFilters()).toEqual({ intakeKind: "REQUIREMENT" });
    const scoped = buildLeadWhere(dashboardLeadKpiFilters());
    expect(scoped).toEqual({
      AND: [{ archivedAt: null }, { intakeKind: "REQUIREMENT" }],
    });
  });

  it("scopes vendor totals to the vendor directory (excludes ledger heads, includes inactive)", () => {
    expect(vendorDirectoryWhereClause()).toEqual({ isLedgerHead: false });
  });
});