import { describe, expect, it } from "vitest";
import { parseRemindersDueBefore } from "@/lib/telemarketing/list-query";

const now = new Date("2026-12-23T05:30:00.000Z");

describe("parseRemindersDueBefore", () => {
  it("defaults to now when missing", () => {
    expect(parseRemindersDueBefore(null, now)).toEqual(now);
  });

  it("defaults to now when invalid", () => {
    expect(parseRemindersDueBefore("tomorrow-ish", now)).toEqual(now);
  });

  it("uses a valid ISO timestamp", () => {
    const iso = "2026-12-23T18:29:59.999Z";
    expect(parseRemindersDueBefore(iso, now)).toEqual(new Date(iso));
  });

  it("caps values more than 2 days ahead to now", () => {
    expect(parseRemindersDueBefore("2027-01-30T00:00:00.000Z", now)).toEqual(now);
  });
});
