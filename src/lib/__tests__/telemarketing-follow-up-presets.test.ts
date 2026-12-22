import { describe, expect, it } from "vitest";
import { followUpPresetDate, FOLLOW_UP_PRESETS } from "@/lib/telemarketing/follow-up-presets";

const now = new Date(2026, 11, 23, 15, 30, 0);

describe("followUpPresetDate", () => {
  it("tomorrow is next day at 10:00 local", () => {
    const d = followUpPresetDate("tomorrow", now);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([
      2026, 11, 24, 10, 0,
    ]);
  });

  it("in 3 days is +3 days at 10:00 local", () => {
    const d = followUpPresetDate("in3days", now);
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([26, 10, 0]);
  });

  it("next week is +7 days at 10:00 local and rolls the month", () => {
    const d = followUpPresetDate("nextWeek", now);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 30, 10]);
    const late = followUpPresetDate("nextWeek", new Date(2026, 11, 28, 9, 0, 0));
    expect([late.getFullYear(), late.getMonth(), late.getDate()]).toEqual([2027, 0, 4]);
  });

  it("does not mutate the input date", () => {
    const input = new Date(now);
    followUpPresetDate("tomorrow", input);
    expect(input.getTime()).toBe(now.getTime());
  });

  it("exposes labels for all presets", () => {
    expect(FOLLOW_UP_PRESETS.map((p) => p.id)).toEqual(["tomorrow", "in3days", "nextWeek"]);
  });
});
