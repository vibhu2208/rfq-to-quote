import { describe, expect, it } from "vitest";
import {
  filterFollowUpsByScope,
  resolveCachedFollowUpScopeItems,
} from "@/lib/leads/follow-up-scope-cache";

const now = new Date("2026-06-15T12:00:00.000Z");

const rows = [
  { id: "1", status: "DONE", dueAt: "2026-06-15T10:00:00.000Z" },
  { id: "2", status: "PENDING", dueAt: "2026-06-15T14:00:00.000Z" },
  { id: "3", status: "OVERDUE", dueAt: "2026-06-10T10:00:00.000Z" },
  { id: "4", status: "PENDING", dueAt: "2026-06-20T10:00:00.000Z" },
];

describe("filterFollowUpsByScope", () => {
  it("returns all rows for all scope", () => {
    expect(filterFollowUpsByScope(rows, "all", now).map((r) => r.id)).toEqual([
      "1",
      "2",
      "3",
      "4",
    ]);
  });

  it("filters pending and overdue scopes", () => {
    expect(filterFollowUpsByScope(rows, "pending", now).map((r) => r.id)).toEqual([
      "2",
      "3",
      "4",
    ]);
    expect(filterFollowUpsByScope(rows, "overdue", now).map((r) => r.id)).toEqual(["3"]);
  });

  it("filters today to open items due on the given day", () => {
    expect(filterFollowUpsByScope(rows, "today", now).map((r) => r.id)).toEqual(["2"]);
  });
});

describe("resolveCachedFollowUpScopeItems", () => {
  it("derives scoped lists from cached all without a direct scope entry", () => {
    const resolved = resolveCachedFollowUpScopeItems({ all: rows }, "pending", now);
    expect(resolved?.map((r) => r.id)).toEqual(["2", "3", "4"]);
  });

  it("prefers a direct cache entry over derivation", () => {
    const resolved = resolveCachedFollowUpScopeItems(
      { all: rows, pending: [rows[2]!] },
      "pending",
      now
    );
    expect(resolved?.map((r) => r.id)).toEqual(["3"]);
  });
});