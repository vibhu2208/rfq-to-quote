const CALENDAR_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parse `YYYY-MM-DD` as a real calendar date; invalid tokens return "". */
export function parseCalendarDateQueryParam(
  raw: string | null | undefined
): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  const match = CALENDAR_DATE_RE.exec(trimmed);
  if (!match) return "";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return "";
  }
  return trimmed;
}

/** True when the URL still carries a non-empty invalid calendar date value. */
export function calendarDateQueryParamNeedsNormalize(
  raw: string | null | undefined,
  parsed: string
): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return false;
  return parsed !== trimmed;
}