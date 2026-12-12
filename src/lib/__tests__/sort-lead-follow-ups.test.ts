import { describe, expect, it } from "vitest";
import {
  partitionLeadFollowUps,
  sortLeadFollowUps,
} from "@/lib/leads/sort-lead-follow-ups";

type Row = { id: string; status: string; dueAt: string };

describe("sortLeadFollowUps", () => {
  const mixed: Row[] = [
    { id: "done-old", status: "DONE", dueAt: "2025-01-01T10:00:00.000Z" },
    { id: "pending-far", status: "PENDING", dueAt: "2026-03-01T10:00:00.000Z" },
    { id: "overdue", status: "OVERDUE", dueAt: "2026-01-05T10:00:00.000Z" },
    { id: "cancel-new", status: "CANCELLED", dueAt: "2026-02-01T10:00:00.000Z" },
    { id: "pending-soon", status: "PENDING", dueAt: "2026-01-10T10:00:00.000Z" },
    { id: "done-new", status: "DONE", dueAt: "2026-01-20T10:00:00.000Z" },
  ];

  it("places all open items before history", () => {
    const sorted = sortLeadFollowUps(mixed);
    const firstHistoryIdx = sorted.findIndex((r) =>
      ["DONE", "CANCELLED"].includes(r.status)
    );
    const lastOpenIdx = sorted.reduce(
      (max, row, idx) =>
        row.status === "PENDING" || row.status === "OVERDUE"
          ? Math.max(max, idx)
          : max,
      -1
    );
    expect(lastOpenIdx).toBeGreaterThanOrEqual(0);
    expect(firstHistoryIdx).toBeGreaterThan(lastOpenIdx);
  });

  it("orders open items with OVERDUE first then soonest due", () => {
    const { active } = partitionLeadFollowUps(mixed);
    expect(active.map((r) => r.id)).toEqual([
      "overdue",
      "pending-soon",
      "pending-far",
    ]);
  });

  it("orders history newest due date first", () => {
    const { history } = partitionLeadFollowUps(mixed);
    expect(history.map((r) => r.id)).toEqual([
      "cancel-new",
      "done-new",
      "done-old",
    ]);
  });

  it("sortLeadFollowUps matches active then history", () => {
    const { active, history } = partitionLeadFollowUps(mixed);
    expect(sortLeadFollowUps(mixed).map((r) => r.id)).toEqual([
      ...active.map((r) => r.id),
      ...history.map((r) => r.id),
    ]);
  });
});