import type { LeadStage } from "@prisma/client";
import { LEAD_STAGE_LABELS, LEAD_STAGES } from "@/lib/leads/constants";

/** Leads card tile: leads in Quote sent or Negotiation stages (not Quote sent alone). */
export const DASHBOARD_LEADS_ACTIVE_QUOTE_STAGES_LABEL =
  "Quote sent + Negotiation";

export function wonThisMonthKpiHint(input: {
  wonThisMonthCount: number;
  quotesCreatedThisMonth: number;
}): string {
  const { wonThisMonthCount, quotesCreatedThisMonth } = input;
  if (quotesCreatedThisMonth <= 0) {
    return "No quotes created this month";
  }
  const pct = Math.round((wonThisMonthCount / quotesCreatedThisMonth) * 100);
  return `${pct}% of ${quotesCreatedThisMonth} quotes created this month`;
}

export function stageDistributionHref(stage: LeadStage): string {
  return `/leads?intakeKind=REQUIREMENT&stage=${stage}`;
}

/** Ensures dashboard follow-up KPIs stay consistent with /leads/follow-ups scopes. */
export function assertFollowUpKpiInvariant(
  pendingFollowUps: number,
  overdueFollowUps: number
): void {
  if (overdueFollowUps > pendingFollowUps) {
    throw new Error(
      `overdue follow-ups (${overdueFollowUps}) cannot exceed pending scope (${pendingFollowUps})`
    );
  }
}

/** Stage labels and drill-down query keys for the dashboard stage distribution list. */
export function dashboardStageDistributionRows(): Array<{
  stage: LeadStage;
  label: string;
  href: string;
}> {
  return LEAD_STAGES.map((stage) => ({
    stage,
    label: LEAD_STAGE_LABELS[stage],
    href: stageDistributionHref(stage),
  }));
}