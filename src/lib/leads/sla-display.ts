import type { LeadStage } from "@prisma/client";
import { TERMINAL_STAGES } from "@/lib/leads/constants";
import { PRE_QUOTE_SLA_STAGES } from "@/lib/leads/sla-status";

const SLA_TIME_ZONE = "Asia/Kolkata";

function isTerminalLeadStage(stage: LeadStage) {
  return (TERMINAL_STAGES as readonly string[]).includes(stage);
}

/** Calendar end-of-deadline instant in IST (business SLA compare). */
export function slaDueInstantUtc(slaDueAt: string | Date | null | undefined): number | null {
  if (slaDueAt == null || slaDueAt === "") return null;
  const d = slaDueAt instanceof Date ? slaDueAt : new Date(slaDueAt);
  const ms = d.getTime();
  return Number.isFinite(ms) ? ms : null;
}

export type LeadSlaDisplayInput = {
  slaDueAt: string | Date | null | undefined;
  leadStage: LeadStage;
  intakeKind?: string | null;
  archivedAt?: string | Date | null;
  /** When true, time-to-first-quote SLA is met (any quote exists). */
  hasQuote?: boolean;
};

/**
 * SLA column rule (KAN-133):
 * - SLA = time-to-first-quote (NEW_LEAD / CONTACTED, no quotes yet).
 * - Overdue only when slaDueAt is in the past under those conditions.
 * - Terminal stages, junk/skipped, archived, post-quote stages, or any quote → "—".
 */
export function leadSlaDisplayLabel(input: LeadSlaDisplayInput): string {
  if (input.archivedAt) return "—";
  if (input.intakeKind === "JUNK" || input.intakeKind === "SKIPPED") return "—";
  if (isTerminalLeadStage(input.leadStage)) return "—";
  if (input.hasQuote) return "—";
  if (!(PRE_QUOTE_SLA_STAGES as readonly string[]).includes(input.leadStage)) {
    return "—";
  }

  const dueMs = slaDueInstantUtc(input.slaDueAt);
  if (dueMs == null) return "—";

  const nowMs = Date.now();
  if (dueMs < nowMs) return "Overdue";
  return "On track";
}

export function leadSlaTimezoneLabel() {
  return SLA_TIME_ZONE;
}