import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isSlotPast,
  pickFirstFutureSlot,
} from "@/components/ui/date-time-picker";

const ZONE = "Asia/Kolkata";

/** Local calendar date used by the picker (year/month/day components). */
function localDay(y: number, mo: number, d: number) {
  return new Date(y, mo - 1, d);
}

describe("isSlotPast", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("treats earlier slots as past on today in the configured zone", () => {
    const now = new Date("2026-12-18T07:47:00.000Z"); // 13:17 IST
    const day = localDay(2026, 12, 18);
    expect(isSlotPast(day, 9, 0, ZONE, now)).toBe(true);
    expect(isSlotPast(day, 13, 17, ZONE, now)).toBe(true);
    expect(isSlotPast(day, 13, 30, ZONE, now)).toBe(false);
    expect(isSlotPast(day, 16, 0, ZONE, now)).toBe(false);
  });

  it("does not mark slots past on a future calendar day", () => {
    const now = new Date("2026-12-18T07:47:00.000Z");
    const tomorrow = localDay(2026, 12, 19);
    expect(isSlotPast(tomorrow, 9, 0, ZONE, now)).toBe(false);
  });

  it("uses timeZone without double-shifting when runtime TZ differs", () => {
    vi.stubEnv("TZ", "America/New_York");
    const now = new Date("2026-12-18T08:17:00.000Z"); // 13:47 IST
    const day = localDay(2026, 12, 18);
    expect(isSlotPast(day, 9, 0, ZONE, now)).toBe(true);
    expect(isSlotPast(day, 13, 30, ZONE, now)).toBe(true);
    expect(isSlotPast(day, 14, 0, ZONE, now)).toBe(false);
    expect(isSlotPast(day, 16, 0, ZONE, now)).toBe(false);
  });
});

describe("pickFirstFutureSlot", () => {
  const nowAt117PmIst = new Date("2026-12-18T07:47:00.000Z"); // 13:17 IST
  const today = localDay(2026, 12, 18);

  it("snaps a morning slot to the next valid future time when picking today", () => {
    expect(pickFirstFutureSlot(today, 9, 0, ZONE, nowAt117PmIst)).toEqual({
      h: 13,
      m: 30,
    });
  });

  it("preserves an afternoon slot that is still in the future", () => {
    expect(pickFirstFutureSlot(today, 16, 0, ZONE, nowAt117PmIst)).toEqual({
      h: 16,
      m: 0,
    });
  });

  it("preserves 9:00 AM when the selected day is tomorrow", () => {
    const tomorrow = localDay(2026, 12, 19);
    expect(pickFirstFutureSlot(tomorrow, 9, 0, ZONE, nowAt117PmIst)).toEqual({
      h: 9,
      m: 0,
    });
  });
});