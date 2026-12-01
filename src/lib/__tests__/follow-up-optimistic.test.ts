import { describe, expect, it } from "vitest";
import {
  isOptimisticFollowUpId,
  nextOpenFollowUpDueAt,
} from "@/lib/leads/follow-up-optimistic";

describe("follow-up optimistic helpers", () => {
  it("detects placeholder follow-up ids", () => {
    expect(isOptimisticFollowUpId("local-123")).toBe(true);
    expect(isOptimisticFollowUpId("optimistic-schedule-1")).toBe(true);
    expect(isOptimisticFollowUpId("cuid_real")).toBe(false);
  });

  it("picks the earliest open follow-up due date", () => {
    const next = nextOpenFollowUpDueAt([
      { status: "DONE", dueAt: "2026-01-01T00:00:00.000Z" },
      { status: "PENDING", dueAt: "2026-02-02T10:00:00.000Z" },
      { status: "OVERDUE", dueAt: "2026-01-15T10:00:00.000Z" },
    ]);
    expect(next).toBe("2026-01-15T10:00:00.000Z");
  });

  it("returns null when nothing is open", () => {
    expect(
      nextOpenFollowUpDueAt([{ status: "DONE", dueAt: "2026-01-01T00:00:00.000Z" }])
    ).toBeNull();
  });
});