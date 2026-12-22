import { describe, expect, it } from "vitest";
import {
  dashboardActiveDealsViewAllLabel,
  dashboardDirectoryTileHrefs,
  dashboardDrilldowns,
  dashboardQuotePipelineStageHref,
} from "@/lib/dashboard-links";
import { formatQuoteListUpdated } from "@/lib/quote-format";
import { buildLeadWhere } from "@/lib/leads/filters";
import { authErrorMessage } from "@/lib/auth-error";
import { canRescheduleFollowUp } from "@/lib/leads/follow-ups";

describe("dashboardDrilldowns", () => {
  const links = dashboardDrilldowns(new Date("2026-11-18T12:00:00"));

  it("opens unprocessed RFQs, assistance, pipeline, and won-this-month", () => {
    expect(links.openRfqs).toBe("/leads?openRfq=1");
    expect(links.needAssistance).toBe("/quotes?assist=1");
    const pipeline = new URLSearchParams(links.pipeline.split("?")[1]);
    expect(pipeline.get("status")?.split(",")).toEqual([
      "SENT",
      "VIEWED",
      "UNDER_NEGOTIATION",
      "REVISED",
    ]);
    const won = new URLSearchParams(links.wonThisMonth.split("?")[1]);
    expect(won.get("updatedFrom")).toBe("2026-11-01");
    expect(won.get("status")).toContain("ACCEPTED");
  });

  it("exposes directory tile hrefs aligned with dashboard counts", () => {
    expect(dashboardDirectoryTileHrefs).toEqual({
      clients: "/clients",
      vendors: "/vendors",
      products: "/products?active=true",
      invoices: "/invoices",
    });
    expect(links.vendors).toBe("/vendors");
    expect(links.products).toBe("/products?active=true");
    expect(links.invoices).toBe("/invoices");
  });

  it("labels active deals view-all with total when the list is truncated", () => {
    expect(dashboardActiveDealsViewAllLabel(12, 5)).toBe("View all (12)");
    expect(dashboardActiveDealsViewAllLabel(5, 5)).toBe("View all");
    expect(dashboardActiveDealsViewAllLabel(3, 5)).toBe("View all");
  });

  it("formats needs-assistance reply timestamps with year like recent quotes", () => {
    const formatted = formatQuoteListUpdated(new Date("2025-06-15T10:30:00.000Z"));
    expect(formatted).toMatch(/^\d{2} \w{3} \d{4}, \d{2}:\d{2}$/);
    expect(formatted).toContain("2025");
  });

  it("links quote pipeline stages to matching /quotes status filters", () => {
    expect(dashboardQuotePipelineStageHref("DRAFT")).toBe("/quotes?status=DRAFT");
    const sent = new URLSearchParams(
      dashboardQuotePipelineStageHref("SENT").split("?")[1]
    );
    expect(sent.get("status")?.split(",")).toEqual(["SENT", "VIEWED"]);
    const negotiating = new URLSearchParams(
      dashboardQuotePipelineStageHref("UNDER_NEGOTIATION").split("?")[1]
    );
    expect(negotiating.get("status")?.split(",")).toEqual([
      "UNDER_NEGOTIATION",
      "REVISED",
    ]);
    expect(links.contactedLeads).toBe(
      "/leads?intakeKind=REQUIREMENT&stage=CONTACTED"
    );
    expect(links.activeQuoteLeadStages).toBe("/leads/pipeline");
  });

  it("opens lead cards on the same population the dashboard counts", () => {
    expect(links.newLeads).toBe("/leads?intakeKind=REQUIREMENT&stage=NEW_LEAD");
    expect(links.totalLeads).toBe("/leads?intakeKind=REQUIREMENT");
    expect(links.hotLeads).toBe("/leads/hot");
    expect(links.wonLeads).toBe("/leads/won");
    expect(links.followUpsPending).toBe("/leads/follow-ups?scope=pending");
  });
});

describe("open RFQ filter", () => {
  it("limits the list to new, needs review, and parsed RFQs", () => {
    expect(buildLeadWhere({ openRfq: true })).toEqual({
      AND: [
        { archivedAt: null },
        { status: { in: ["NEW", "NEEDS_REVIEW", "PARSED"] } },
      ],
    });
  });
});

describe("canRescheduleFollowUp", () => {
  it("does not reopen a completed or cancelled follow-up", () => {
    expect(canRescheduleFollowUp("PENDING")).toBe(true);
    expect(canRescheduleFollowUp("OVERDUE")).toBe(true);
    expect(canRescheduleFollowUp("DONE")).toBe(false);
    expect(canRescheduleFollowUp("CANCELLED")).toBe(false);
  });
});

describe("authErrorMessage", () => {
  it("explains a cold-start configuration error and unknown codes", () => {
    expect(authErrorMessage("Configuration")).toMatch(/idle/i);
    expect(authErrorMessage("")).toMatch(/try again/i);
    expect(authErrorMessage("SomethingNew")).toMatch(/try again/i);
    expect(authErrorMessage("__proto__")).toMatch(/try again/i);
    expect(authErrorMessage("constructor")).toMatch(/try again/i);
  });
});
