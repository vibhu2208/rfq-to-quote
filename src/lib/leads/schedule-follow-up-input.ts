import { parseLocalDateTimeValue, toLocalDateTimeValue } from "@/components/ui/date-time-picker";
import { validateFutureDateTime } from "@/lib/datetime/future-datetime";

export type ScheduleFollowUpInputResult =
  | { ok: true; due: Date; dueIso: string }
  | { ok: false; message: string };

/** `min` for datetime-local: current local date/time (YYYY-MM-DDTHH:mm). */
export function minLocalDateTimeInputValue(now: Date = new Date()): string {
  return toLocalDateTimeValue(now);
}

export function parseScheduleFollowUpDueInput(
  followDue: string,
  now: Date = new Date()
): ScheduleFollowUpInputResult {
  if (!followDue.trim()) {
    return { ok: false, message: "Pick a date and time" };
  }
  const due = parseLocalDateTimeValue(followDue) ?? new Date(followDue);
  if (Number.isNaN(due.getTime())) {
    return { ok: false, message: "Pick a valid date and time" };
  }
  const futureErr = validateFutureDateTime(due, now);
  if (futureErr) {
    return { ok: false, message: futureErr };
  }
  return { ok: true, due, dueIso: due.toISOString() };
}