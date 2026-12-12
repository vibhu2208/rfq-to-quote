import { describe, expect, it } from "vitest";
import { sumStatusCounts } from "@/lib/dashboard/page-data";
import {
  dashboardLeadKpiFilters,
  leadsWorkbenchDefaultIntakeKind,
} from "@/lib/dashboard/lead-kpi-scope";
import { buildLeadWhere } from "@/lib/leads/filters";
import { vendorDirectoryWhereClause } from "@/lib/vendor-ledger-head";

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