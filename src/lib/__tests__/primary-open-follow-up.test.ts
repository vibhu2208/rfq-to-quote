import { describe, expect, it } from "vitest";
import {
  pickPrimaryOpenFollowUp,
  resolveLeadNextFollowUpAt,
} from "@/lib/leads/primary-open-follow-up";

type Row = { id: string; status: string; dueAt: string };

describe("pickPrimaryOpenFollowUp", () => {
  it("picks soonest pending due date among open items", () => {
    const rows: Row[] = [
      { id: "pending-later", status: "PENDING", dueAt: "2026-12-12T10:00:00.000Z" },
      { id: "pending-sooner", status: "PENDING", dueAt: "2026-12-10T10:00:00.000Z" },
      { id: "done", status: "DONE", dueAt: "2026-12-09T10:00:00.000Z" },
      { id: "cancelled", status: "CANCELLED", dueAt: "2026-12-08T10:00:00.000Z" },
    ];
    expect(pickPrimaryOpenFollowUp(rows)?.id).toBe("pending-sooner");
  });

  it("ranks overdue ahead of an earlier pending due date", () => {
    const rows: Row[] = [
      { id: "pending-soon", status: "PENDING", dueAt: "2026-12-05T10:00:00.000Z" },
      { id: "overdue", status: "OVERDUE", dueAt: "2026-12-11T10:00:00.000Z" },
    ];
    expect(pickPrimaryOpenFollowUp(rows)?.id).toBe("overdue");
  });

  it("ignores closed statuses", () => {
    const rows: Row[] = [
      { id: "done", status: "DONE", dueAt: "2026-12-01T10:00:00.000Z" },
      { id: "pending", status: "PENDING", dueAt: "2026-12-20T10:00:00.000Z" },
    ];
    expect(pickPrimaryOpenFollowUp(rows)?.id).toBe("pending");
  });
});

describe("resolveLeadNextFollowUpAt", () => {
  it("prefers open follow-ups over stale nextFollowUpAt pointer", () => {
    const iso = resolveLeadNextFollowUpAt({
      nextFollowUpAt: "2026-12-12T10:00:00.000Z",
      followUps: [
        { status: "PENDING", dueAt: "2026-12-10T10:00:00.000Z" },
        { status: "PENDING", dueAt: "2026-12-12T10:00:00.000Z" },
      ],
    });
    expect(iso).toBe("2026-12-10T10:00:00.000Z");
  });
});