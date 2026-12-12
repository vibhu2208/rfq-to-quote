import { QUOTE_TIME_ZONE } from "@/lib/quote-format";

const IST = QUOTE_TIME_ZONE;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function istCalendarParts(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value;
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  return { year, month, day };
}

/** Inclusive UTC bounds for the current calendar day in IST (Asia/Kolkata, UTC+5:30). */
export function istDayBounds(now = new Date()): {
  startOfDayUtc: Date;
  endOfDayUtc: Date;
} {
  const { year, month, day } = istCalendarParts(now);
  const startOfDayUtc = new Date(
    Date.UTC(year, month - 1, day, 0, 0, 0, 0) - IST_OFFSET_MS
  );
  const endOfDayUtc = new Date(
    Date.UTC(year, month - 1, day, 23, 59, 59, 999) - IST_OFFSET_MS
  );
  return { startOfDayUtc, endOfDayUtc };
}