import { describe, expect, it } from "vitest";
import { callbackBadge, endOfLocalDay } from "@/lib/telemarketing/callback-badge";

const now = new Date(2026, 11, 23, 11, 0, 0);
const nowMs = now.getTime();
const eod = endOfLocalDay(now).getTime();

function at(h: number, m = 0, dayOffset = 0) {
  return new Date(2026, 11, 23 + dayOffset, h, m, 0).toISOString();
}

describe("endOfLocalDay", () => {
  it("returns 23:59:59.999 local time on the same day", () => {
    const d = endOfLocalDay(now);
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(11);
    expect(d.getDate()).toBe(23);
    expect(d.getHours()).toBe(23);
    expect(d.getMinutes()).toBe(59);
    expect(d.getSeconds()).toBe(59);
    expect(d.getMilliseconds()).toBe(999);
  });
});

describe("callbackBadge", () => {
  it("returns null with no reminders", () => {
    expect(callbackBadge([], nowMs, eod)).toBeNull();
  });

  it("flags a past reminder as overdue", () => {
    expect(callbackBadge([{ dueAt: at(9) }], nowMs, eod)).toEqual({
      kind: "overdue",
      dueAt: at(9),
    });
  });

  it("flags a reminder later today as due today", () => {
    expect(callbackBadge([{ dueAt: at(16) }], nowMs, eod)).toEqual({
      kind: "today",
      dueAt: at(16),
    });
  });

  it("ignores reminders after today", () => {
    expect(callbackBadge([{ dueAt: at(10, 0, 1) }], nowMs, eod)).toBeNull();
  });

  it("prefers overdue over due today, earliest first", () => {
    expect(
      callbackBadge(
        [{ dueAt: at(16) }, { dueAt: at(10) }, { dueAt: at(8) }],
        nowMs,
        eod
      )
    ).toEqual({ kind: "overdue", dueAt: at(8) });
  });

  it("ignores non-pending reminders when status is present", () => {
    expect(
      callbackBadge([{ dueAt: at(9), status: "DONE" }], nowMs, eod)
    ).toBeNull();
  });

  it("ignores unparseable dates", () => {
    expect(callbackBadge([{ dueAt: "not-a-date" }], nowMs, eod)).toBeNull();
  });
});
