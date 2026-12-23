import { describe, expect, it } from "vitest";
import type { DashboardPageData } from "@/lib/dashboard/types";
import {
  parseDashboardPageDataJson,
  serializeDashboardPageData,
} from "@/lib/dashboard/json";

describe("dashboard json", () => {
  it("round-trips dates on wire payloads", () => {
    const data: DashboardPageData = {
      now: new Date("2026-06-10T12:00:00.000Z"),
      monthStart: new Date("2026-06-01T00:00:00.000Z"),
      productCount: 2,
      quoteCount: 3,
      rfqCount: 1,
      assistCount: 0,
      draftCount: 1,
      pipelineCount: 2,
      wonThisMonth: 1,
      quotesThisMonth: 4,
      clientCount: 5,
      vendorCount: 6,
      invoiceOpenCount: 2,
      recentQuotes: [
        {
          id: "q1",
          quoteNumber: "Q-1",
          buyerCompany: "Acme",
          buyerName: null,
          status: "DRAFT",
          updatedAt: new Date("2026-06-09T00:00:00.000Z"),
          grandTotal: "100",
          needsAssistance: false,
        },
      ],
      assistQuotes: [],
      pipelineQuotes: [],
      statusCount: { DRAFT: 1 },
      pipelineValue: 500,
      wonValue: 200,
      newThisWeek: 1,
      leadKpis: {
        totalLeads: 10,
        filteredLeads: 10,
        byStage: {} as DashboardPageData["leadKpis"]["byStage"],
        newLeads: 2,
        contacted: 1,
        qualified: 1,
        quotationsSent: 1,
        hotUrgent: 0,
        leadsWon: 1,
        dealsLost: 0,
        disqualified: 0,
        conversionRate: 0.1,
        quotationToWinRatio: 0.2,
        monthlyAcquisition: [],
        stageDistribution: [],
        pendingFollowUps: 0,
        overdueFollowUps: 0,
        excludedIntake: 0,
        sourcePerformance: [],
        salespersonPerformance: [],
      },
    };

    const json = serializeDashboardPageData(data);
    const parsed = parseDashboardPageDataJson(json);
    expect(parsed.now.toISOString()).toBe(data.now.toISOString());
    expect(parsed.recentQuotes[0].updatedAt.toISOString()).toBe(
      data.recentQuotes[0].updatedAt.toISOString()
    );
    expect(parsed.productCount).toBe(2);
  });
});