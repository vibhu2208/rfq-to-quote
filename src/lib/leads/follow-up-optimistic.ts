export function isOptimisticFollowUpId(id: string): boolean {
  return id.startsWith("local-") || id.startsWith("optimistic-");
}

import { partitionLeadFollowUps } from "@/lib/leads/sort-lead-follow-ups";
import { pickPrimaryOpenFollowUp } from "@/lib/leads/primary-open-follow-up";

export function nextOpenFollowUpDueAt(
  followUps: Array<{ status: string; dueAt: string }>
): string | null {
  return pickPrimaryOpenFollowUp(followUps)?.dueAt ?? null;
}

/** Open follow-ups in sortLeadFollowUps active order (overdue first, then soonest due). */
export function openFollowUps<T extends { status: string; dueAt: string }>(
  followUps: T[]
): T[] {
  return partitionLeadFollowUps(followUps).active;
}