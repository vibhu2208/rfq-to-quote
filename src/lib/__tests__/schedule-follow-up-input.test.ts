import { describe, expect, it } from "vitest";
import {
  minLocalDateTimeInputValue,
  parseScheduleFollowUpDueInput,
} from "@/lib/leads/schedule-follow-up-input";

describe("parseScheduleFollowUpDueInput", () => {
  const now = new Date("2026-06-15T12:00:00.000Z");

  it("rejects empty input", () => {
    expect(parseScheduleFollowUpDueInput("", now).ok).toBe(false);
  });

  it("rejects invalid datetime strings", () => {
    const result = parseScheduleFollowUpDueInput("not-a-date", now);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toMatch(/valid date/i);
    }
  });

  it("rejects datetimes in the past", () => {
    const result = parseScheduleFollowUpDueInput("2020-01-01T10:00", now);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toBe("Follow-up must be in the future");
    }
  });

  it("accepts a future local datetime", () => {
    const result = parseScheduleFollowUpDueInput("2026-12-01T10:00", now);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.dueIso).toBe(result.due.toISOString());
    }
  });
});

describe("minLocalDateTimeInputValue", () => {
  it("formats local YYYY-MM-DDTHH:mm", () => {
    const value = minLocalDateTimeInputValue(new Date("2026-03-04T09:05:00"));
    expect(value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });
});