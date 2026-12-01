import type { LeadStage } from "@prisma/client";
import { TERMINAL_STAGES } from "@/lib/leads/constants";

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
};

/**
 * SLA column rule (KAN-133):
 * - Default SLA = lead creation/stage reset + 24h stored on `slaDueAt` (UTC instant).
 * - Overdue only when that instant is in the past, for open pipeline leads.
 * - Closed / lost / disqualified, junk/skipped intake, and archived leads show "—".
 */
export function leadSlaDisplayLabel(input: LeadSlaDisplayInput): string {
  if (input.archivedAt) return "—";
  if (input.intakeKind === "JUNK" || input.intakeKind === "SKIPPED") return "—";
  if (isTerminalLeadStage(input.leadStage)) return "—";

  const dueMs = slaDueInstantUtc(input.slaDueAt);
  if (dueMs == null) return "—";

  const nowMs = Date.now();
  if (dueMs < nowMs) return "Overdue";
  return "On track";
}

export function leadSlaTimezoneLabel() {
  return SLA_TIME_ZONE;
}