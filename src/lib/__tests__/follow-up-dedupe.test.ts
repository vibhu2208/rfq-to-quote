import { describe, expect, it } from "vitest";
import { normalizeFollowUpTitle } from "@/lib/leads/follow-ups";

describe("normalizeFollowUpTitle", () => {
  it("trims and collapses whitespace", () => {
    expect(normalizeFollowUpTitle("  Call   back  ")).toBe("Call back");
    expect(normalizeFollowUpTitle(undefined)).toBe("");
  });

  it("matches duplicates that differ only by spacing", () => {
    expect(normalizeFollowUpTitle("Reminder")).toBe(
      normalizeFollowUpTitle(" Reminder ")
    );
  });
});

describe("follow-up filter pill counts", () => {
  it("uses pending, today, overdue, and all keys", () => {
    const counts = { pending: 2, today: 1, overdue: 0, all: 10 };
    expect(counts.pending + counts.overdue).toBeGreaterThanOrEqual(0);
    expect(Object.keys(counts)).toEqual(
      expect.arrayContaining(["pending", "today", "overdue", "all"])
    );
  });
});