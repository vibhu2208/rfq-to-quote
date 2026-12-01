export function isOptimisticFollowUpId(id: string): boolean {
  return id.startsWith("local-") || id.startsWith("optimistic-");
}

export function nextOpenFollowUpDueAt(
  followUps: Array<{ status: string; dueAt: string }>
): string | null {
  const open = followUps
    .filter((f) => f.status === "PENDING" || f.status === "OVERDUE")
    .sort(
      (a, b) =>
        new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
    );
  return open[0]?.dueAt ?? null;
}