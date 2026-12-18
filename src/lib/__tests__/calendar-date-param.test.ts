import { describe, expect, it } from "vitest";
import {
  calendarDateQueryParamNeedsNormalize,
  parseCalendarDateQueryParam,
} from "@/lib/calendar-date-param";

describe("parseCalendarDateQueryParam", () => {
  it("accepts valid YYYY-MM-DD dates", () => {
    expect(parseCalendarDateQueryParam("2026-11-01")).toBe("2026-11-01");
    expect(parseCalendarDateQueryParam(" 2026-11-01 ")).toBe("2026-11-01");
  });

  it("rejects invalid or non-calendar tokens", () => {
    expect(parseCalendarDateQueryParam("not-a-date")).toBe("");
    expect(parseCalendarDateQueryParam("2026-13-01")).toBe("");
    expect(parseCalendarDateQueryParam("2026-02-30")).toBe("");
    expect(parseCalendarDateQueryParam("26-11-01")).toBe("");
    expect(parseCalendarDateQueryParam("")).toBe("");
  });
});

describe("calendarDateQueryParamNeedsNormalize", () => {
  it("flags invalid raw date query values", () => {
    expect(calendarDateQueryParamNeedsNormalize("not-a-date", "")).toBe(true);
    expect(calendarDateQueryParamNeedsNormalize("2026-11-01", "2026-11-01")).toBe(
      false
    );
    expect(calendarDateQueryParamNeedsNormalize(null, "")).toBe(false);
  });
});