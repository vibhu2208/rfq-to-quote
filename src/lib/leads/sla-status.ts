import type { LeadStage } from "@prisma/client";
import { TERMINAL_STAGES } from "@/lib/leads/constants";

/** Stages where time-to-first-quote SLA applies. */
export const PRE_QUOTE_SLA_STAGES: LeadStage[] = ["NEW_LEAD", "CONTACTED"];

export type LeadSlaQuoteHint = {
  quotes?: Array<{ id?: string }>;
  _count?: { quotes?: number };
};

export function leadHasAnyQuote(row: LeadSlaQuoteHint): boolean {
  if ((row.quotes?.length ?? 0) > 0) return true;
  return (row._count?.quotes ?? 0) > 0;
}

export function isLeadSlaTracked(
  leadStage: LeadStage,
  hasQuote: boolean
): boolean {
  if (TERMINAL_STAGES.includes(leadStage)) return false;
  if (hasQuote) return false;
  return PRE_QUOTE_SLA_STAGES.includes(leadStage);
}

export type SlaDisplayLabel = "—" | "On track" | "Overdue";

export function leadSlaDisplayLabel(input: {
  leadStage: LeadStage;
  slaDueAt: string | Date | null | undefined;
  hasQuote: boolean;
  nowMs?: number;
}): SlaDisplayLabel {
  if (!isLeadSlaTracked(input.leadStage, input.hasQuote)) return "—";
  if (!input.slaDueAt) return "—";
  const due = new Date(input.slaDueAt).getTime();
  if (!Number.isFinite(due)) return "—";
  const now = input.nowMs ?? Date.now();
  if (due < now) return "Overdue";
  return "On track";
}