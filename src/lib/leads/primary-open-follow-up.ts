import {
  partitionLeadFollowUps,
  type LeadFollowUpSortable,
} from "@/lib/leads/sort-lead-follow-ups";

export type FollowUpDueCheckable = {
  status: string;
  dueAt: string | Date;
};

/** Soonest open follow-up: same ordering as `sortLeadFollowUps` active partition. */
export function pickPrimaryOpenFollowUp<T extends LeadFollowUpSortable>(
  followUps: readonly T[]
): T | null {
  const { active } = partitionLeadFollowUps([...followUps]);
  return active[0] ?? null;
}

export function isFollowUpOverdue(
  followUp: FollowUpDueCheckable,
  now: Date = new Date()
): boolean {
  if (followUp.status === "OVERDUE") return true;
  const dueMs = new Date(followUp.dueAt).getTime();
  return Number.isFinite(dueMs) && dueMs < now.getTime();
}

/** Effective next follow-up instant for list chips — prefers open rows over stale pointers. */
export function resolveLeadNextFollowUpAt(input: {
  nextFollowUpAt?: string | Date | null;
  followUps?: readonly LeadFollowUpSortable[];
}): string | null {
  const primary = input.followUps?.length
    ? pickPrimaryOpenFollowUp(input.followUps)
    : null;
  if (primary) return new Date(primary.dueAt).toISOString();
  if (input.nextFollowUpAt == null || input.nextFollowUpAt === "") return null;
  return new Date(input.nextFollowUpAt).toISOString();
}