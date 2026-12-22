import { format, startOfMonth } from "date-fns";
import {
  PIPELINE_QUOTE_STATUSES,
  quoteListQuery,
  WON_QUOTE_STATUSES,
} from "@/lib/quote-list";
import { stageDistributionHref } from "@/lib/dashboard/summary";

/** Deep links for dashboard tiles. Counts and destinations share these filters. */
export function dashboardDrilldowns(now = new Date()) {
  const monthStart = format(startOfMonth(now), "yyyy-MM-dd");
  return {
    openRfqs: "/leads?openRfq=1",
    pipeline: quoteListQuery({ status: PIPELINE_QUOTE_STATUSES.join(",") }),
    needAssistance: "/quotes?assist=1",
    wonThisMonth: quoteListQuery({
      status: WON_QUOTE_STATUSES.join(","),
      updatedFrom: monthStart,
    }),
    totalLeads: "/leads?intakeKind=REQUIREMENT",
    newLeads: "/leads?intakeKind=REQUIREMENT&stage=NEW_LEAD",
    hotLeads: "/leads/hot",
    wonLeads: "/leads/won",
    lostLeads: "/leads/lost",
    followUps: "/leads/follow-ups",
    followUpsPending: "/leads/follow-ups?scope=pending",
    followUpsOverdue: "/leads/follow-ups?scope=overdue",
    contactedLeads: stageDistributionHref("CONTACTED"),
    qualifiedLeads: stageDistributionHref("QUALIFIED"),
    /** Quote sent and Negotiation — same population as the combined dashboard KPI. */
    activeQuoteLeadStages: "/leads/pipeline",
    vendors: "/vendors",
    products: "/products?active=true",
    invoices: "/invoices",
  };
}

/** Quick-actions count tiles — align list filters with dashboard counts where applicable. */
export const dashboardDirectoryTileHrefs = {
  clients: "/clients",
  vendors: "/vendors",
  products: "/products?active=true",
  invoices: "/invoices",
} as const;

/** Deep link for a single quote status bucket on `/quotes`. */
export function dashboardQuotePipelineStageHref(stepKey: string): string {
  switch (stepKey) {
    case "DRAFT":
      return quoteListQuery({ status: "DRAFT" });
    case "SENT":
      return quoteListQuery({ status: "SENT,VIEWED" });
    case "UNDER_NEGOTIATION":
      return quoteListQuery({ status: "UNDER_NEGOTIATION,REVISED" });
    case "ACCEPTED":
      return quoteListQuery({ status: WON_QUOTE_STATUSES.join(",") });
    default:
      return "/quotes";
  }
}

export function dashboardActiveDealsViewAllLabel(
  pipelineCount: number,
  shownCount: number
): string {
  if (pipelineCount > shownCount) {
    return `View all (${pipelineCount})`;
  }
  return "View all";
}
