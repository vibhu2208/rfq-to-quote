export function isOptimisticFollowUpId(id: string): boolean {
  return id.startsWith("local-") || id.startsWith("optimistic-");
}

export function nextOpenFollowUpDueAt(
  followUps: Array<{ status: string; dueAt: string }>
): string | null {
  const open = openFollowUps(followUps);
  return open[0]?.dueAt ?? null;
}

/** Earliest pending/overdue follow-up for header chips and list previews. */
export function openFollowUps<T extends { status: string; dueAt: string }>(
  followUps: T[]
): T[] {
  return followUps
    .filter((f) => f.status === "PENDING" || f.status === "OVERDUE")
    .sort(
      (a, b) =>
        new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
    );
}