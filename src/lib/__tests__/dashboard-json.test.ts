import { describe, expect, it } from "vitest";
import type { DashboardPageData } from "@/lib/dashboard/types";
import {
  dashboardPageDataAfterCacheRoundTrip,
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

  it("survives unstable_cache JSON round-trip on warm hits", () => {
    const data: DashboardPageData = {
      now: new Date("2026-06-10T12:00:00.000Z"),
      monthStart: new Date("2026-06-01T00:00:00.000Z"),
      productCount: 0,
      quoteCount: 0,
      rfqCount: 0,
      assistCount: 0,
      draftCount: 0,
      pipelineCount: 0,
      wonThisMonth: 0,
      quotesThisMonth: 0,
      clientCount: 0,
      vendorCount: 0,
      invoiceOpenCount: 0,
      recentQuotes: [
        {
          id: "q1",
          quoteNumber: "Q-1",
          buyerCompany: "Acme",
          buyerName: null,
          status: "DRAFT",
          updatedAt: new Date("2026-06-09T00:00:00.000Z"),
          grandTotal: { d: [100], e: 2, s: 1 },
          needsAssistance: false,
        },
      ],
      assistQuotes: [
        {
          id: "q2",
          quoteNumber: "Q-2",
          buyerCompany: null,
          buyerName: "Buyer",
          status: "SENT",
          updatedAt: new Date("2026-06-08T00:00:00.000Z"),
          grandTotal: "250.5",
          needsAssistance: true,
          lastBuyerReplyAt: new Date("2026-06-08T01:00:00.000Z"),
          lastReplyIntent: "COUNTER",
          assistanceReason: "pricing",
          lastAnalysisSummary: "summary",
        },
      ],
      pipelineQuotes: [],
      statusCount: {},
      pipelineValue: 0,
      wonValue: 0,
      newThisWeek: 0,
      leadKpis: {
        totalLeads: 0,
        filteredLeads: 0,
        byStage: {} as DashboardPageData["leadKpis"]["byStage"],
        newLeads: 0,
        contacted: 0,
        qualified: 0,
        quotationsSent: 0,
        hotUrgent: 0,
        leadsWon: 0,
        dealsLost: 0,
        disqualified: 0,
        conversionRate: 0,
        quotationToWinRatio: 0,
        monthlyAcquisition: [],
        stageDistribution: [],
        pendingFollowUps: 0,
        overdueFollowUps: 0,
        excludedIntake: 0,
        sourcePerformance: [],
        salespersonPerformance: [],
      },
    };

    const cacheHit = dashboardPageDataAfterCacheRoundTrip(data);
    expect(() => serializeDashboardPageData(cacheHit)).not.toThrow();
    const reserialized = serializeDashboardPageData(cacheHit);
    expect(reserialized.now).toBe("2026-06-10T12:00:00.000Z");
    expect(reserialized.recentQuotes[0].updatedAt).toBe(
      "2026-06-09T00:00:00.000Z"
    );
    expect(reserialized.assistQuotes[0].lastBuyerReplyAt).toBe(
      "2026-06-08T01:00:00.000Z"
    );
  });
});