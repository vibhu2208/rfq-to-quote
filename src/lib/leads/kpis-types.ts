import type { LeadStage } from "@prisma/client";

export type LeadKpis = {
  totalLeads: number;
  filteredLeads: number;
  byStage: Record<LeadStage, number>;
  newLeads: number;
  contacted: number;
  qualified: number;
  quotationsSent: number;
  hotUrgent: number;
  leadsWon: number;
  dealsLost: number;
  disqualified: number;
  conversionRate: number;
  quotationToWinRatio: number;
  monthlyAcquisition: { month: string; count: number }[];
  stageDistribution: { stage: LeadStage; count: number }[];
  pendingFollowUps: number;
  overdueFollowUps: number;
  /** Junk + skipped mail excluded from the requirement totals. */
  excludedIntake: number;
  sourcePerformance: { channel: string; count: number; won: number }[];
  salespersonPerformance: {
    userId: string;
    name: string;
    email: string;
    total: number;
    won: number;
    lost: number;
  }[];
};