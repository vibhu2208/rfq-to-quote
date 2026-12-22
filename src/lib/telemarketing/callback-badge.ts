export type CallbackBadge = { kind: "overdue" | "today"; dueAt: string };

type ReminderLike = { dueAt: string; status?: string };

export function endOfLocalDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

/** Most urgent pending reminder: overdue beats due-later-today; earliest wins within a kind. */
export function callbackBadge(
  reminders: ReminderLike[],
  nowMs: number,
  endOfDayMs: number
): CallbackBadge | null {
  let best: { kind: CallbackBadge["kind"]; dueAt: string; ms: number } | null = null;
  for (const r of reminders) {
    if (r.status && r.status !== "PENDING") continue;
    const ms = new Date(r.dueAt).getTime();
    if (!Number.isFinite(ms) || ms > endOfDayMs) continue;
    const kind = ms < nowMs ? "overdue" : "today";
    if (
      !best ||
      (kind === "overdue" && best.kind === "today") ||
      (kind === best.kind && ms < best.ms)
    ) {
      best = { kind, dueAt: r.dueAt, ms };
    }
  }
  return best ? { kind: best.kind, dueAt: best.dueAt } : null;
}
