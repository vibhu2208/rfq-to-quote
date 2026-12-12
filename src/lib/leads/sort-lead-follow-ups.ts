export type LeadFollowUpSortable = {
  status: string;
  dueAt: string;
};

const HISTORY_STATUSES = new Set([
  "DONE",
  "COMPLETED",
  "CANCELLED",
  "SKIPPED",
]);

export function isOpenLeadFollowUpStatus(status: string): boolean {
  return status === "PENDING" || status === "OVERDUE";
}

export function isHistoryLeadFollowUpStatus(status: string): boolean {
  return HISTORY_STATUSES.has(status);
}

function compareActiveFollowUps(
  a: LeadFollowUpSortable,
  b: LeadFollowUpSortable
): number {
  if (a.status !== b.status) {
    if (a.status === "OVERDUE") return -1;
    if (b.status === "OVERDUE") return 1;
  }
  return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
}

function compareHistoryFollowUps(
  a: LeadFollowUpSortable,
  b: LeadFollowUpSortable
): number {
  return new Date(b.dueAt).getTime() - new Date(a.dueAt).getTime();
}

/** Open follow-ups first (overdue, then soonest due); closed history newest-first below. */
export function partitionLeadFollowUps<T extends LeadFollowUpSortable>(
  items: T[]
): { active: T[]; history: T[] } {
  const active: T[] = [];
  const history: T[] = [];

  for (const item of items) {
    if (isOpenLeadFollowUpStatus(item.status)) {
      active.push(item);
    } else {
      history.push(item);
    }
  }

  active.sort(compareActiveFollowUps);
  history.sort(compareHistoryFollowUps);

  return { active, history };
}

export function sortLeadFollowUps<T extends LeadFollowUpSortable>(
  items: T[]
): T[] {
  const { active, history } = partitionLeadFollowUps(items);
  return [...active, ...history];
}