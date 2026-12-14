import { describe, expect, it } from "vitest";
import { istDayBounds } from "@/lib/datetime/ist-day-bounds";

describe("istDayBounds", () => {
  it("uses the IST calendar day for a late-evening UTC instant", () => {
    const now = new Date("2026-12-12T19:01:00.000Z");
    const { startOfDayUtc, endOfDayUtc } = istDayBounds(now);

    expect(startOfDayUtc.toISOString()).toBe("2026-12-12T18:30:00.000Z");
    expect(endOfDayUtc.toISOString()).toBe("2026-12-13T18:29:59.999Z");

    const yesterdayMorningIst = new Date("2026-12-12T04:30:00.000Z");
    expect(yesterdayMorningIst >= startOfDayUtc).toBe(false);

    const todayLateMorningIst = new Date("2026-12-13T05:30:00.000Z");
    expect(todayLateMorningIst >= startOfDayUtc).toBe(true);
    expect(todayLateMorningIst <= endOfDayUtc).toBe(true);
  });
});