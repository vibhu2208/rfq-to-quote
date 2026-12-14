import { describe, expect, it } from "vitest";
import {
  partitionLeadFollowUps,
  sortLeadFollowUps,
} from "@/lib/leads/sort-lead-follow-ups";

type Row = {
  id: string;
  status: string;
  dueAt: string;
  completedAt?: string;
  updatedAt?: string;
};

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

  it("orders history by due date when completion timestamps are absent", () => {
    const { history } = partitionLeadFollowUps(mixed);
    expect(history.map((r) => r.id)).toEqual([
      "cancel-new",
      "done-new",
      "done-old",
    ]);
  });

  it("orders history by completedAt then updatedAt before dueAt", () => {
    const rows: Row[] = [
      {
        id: "future-due-done-today",
        status: "DONE",
        dueAt: "2026-12-28T10:00:00.000Z",
        completedAt: "2026-12-12T09:00:00.000Z",
      },
      {
        id: "old-due-done-earlier",
        status: "DONE",
        dueAt: "2026-12-10T10:00:00.000Z",
        completedAt: "2026-12-11T09:00:00.000Z",
      },
      {
        id: "no-completed-falls-back-updated",
        status: "CANCELLED",
        dueAt: "2026-12-01T10:00:00.000Z",
        updatedAt: "2026-12-12T08:00:00.000Z",
      },
    ];
    const { history } = partitionLeadFollowUps(rows);
    expect(history.map((r) => r.id)).toEqual([
      "future-due-done-today",
      "no-completed-falls-back-updated",
      "old-due-done-earlier",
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