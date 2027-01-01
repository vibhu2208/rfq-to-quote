import { describe, expect, it } from "vitest";
import { istDayBounds } from "@/lib/datetime/ist-day-bounds";
import {
  filterFollowUpsByScope,
  followUpAccessCacheKey,
  followUpItemsForScope,
  followUpListQueryForScope,
  followUpScopeUrlNeedsNormalize,
  parseFollowUpScope,
  resolveCachedFollowUpScopeItems,
} from "@/lib/leads/follow-up-scope-cache";

const now = new Date("2026-06-15T12:00:00.000Z");

const rows = [
  { id: "1", status: "DONE", dueAt: "2026-06-15T10:00:00.000Z" },
  { id: "2", status: "PENDING", dueAt: "2026-06-15T14:00:00.000Z" },
  { id: "3", status: "OVERDUE", dueAt: "2026-06-10T10:00:00.000Z" },
  { id: "4", status: "PENDING", dueAt: "2026-06-20T10:00:00.000Z" },
];

describe("parseFollowUpScope", () => {
  it("accepts valid scopes case-insensitively", () => {
    expect(parseFollowUpScope("pending")).toBe("pending");
    expect(parseFollowUpScope("PENDING")).toBe("pending");
    expect(parseFollowUpScope("Overdue")).toBe("overdue");
    expect(parseFollowUpScope("TODAY")).toBe("today");
    expect(parseFollowUpScope("all")).toBe("all");
  });

  it("defaults to pending when missing or invalid", () => {
    expect(parseFollowUpScope(null)).toBe("pending");
    expect(parseFollowUpScope(undefined)).toBe("pending");
    expect(parseFollowUpScope("")).toBe("pending");
    expect(parseFollowUpScope("  ")).toBe("pending");
    expect(parseFollowUpScope("nope")).toBe("pending");
    expect(parseFollowUpScope("INVALID")).toBe("pending");
  });
});

describe("followUpScopeUrlNeedsNormalize", () => {
  it("flags invalid scope query values for URL cleanup", () => {
    expect(followUpScopeUrlNeedsNormalize("INVALID")).toBe(true);
    expect(followUpScopeUrlNeedsNormalize("pending")).toBe(false);
    expect(followUpScopeUrlNeedsNormalize(null)).toBe(false);
  });
});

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

  it("never lets future PENDING rows through overdue scope", () => {
    const pendingScopeRows = filterFollowUpsByScope(rows, "pending", now);
    expect(pendingScopeRows).toHaveLength(3);
    const overdue = followUpItemsForScope(pendingScopeRows, "overdue", now);
    expect(overdue.map((r) => r.id)).toEqual(["3"]);
    expect(overdue.every((r) => r.status === "OVERDUE")).toBe(true);
  });

  it("followUpListQueryForScope overdue matches overdue-only status filter", () => {
    expect(followUpListQueryForScope("overdue", now)).toEqual({
      status: ["OVERDUE"],
    });
    expect(followUpListQueryForScope("pending", now)).toEqual({
      status: ["PENDING", "OVERDUE"],
    });
    expect(followUpListQueryForScope("all", now)).toEqual({});
  });

  it("filters today to open items due on the given day", () => {
    expect(filterFollowUpsByScope(rows, "today", now).map((r) => r.id)).toEqual(["2"]);
  });
});

describe("followUpListQueryForScope (IST today)", () => {
  it("aligns today filter bounds with istDayBounds", () => {
    const now = new Date("2026-12-12T19:01:00.000Z");
    const query = followUpListQueryForScope("today", now);
    const bounds = istDayBounds(now);
    expect(query.dueAfter?.toISOString()).toBe(bounds.startOfDayUtc.toISOString());
    expect(query.dueBefore?.toISOString()).toBe(bounds.endOfDayUtc.toISOString());
  });
});

describe("followUpAccessCacheKey", () => {
  it("keys by userId and canViewAll so actors do not share follow-up caches", () => {
    expect(followUpAccessCacheKey("rep-1", false)).toBe("rep-1:own");
    expect(followUpAccessCacheKey("mgr-1", true)).toBe("mgr-1:all");
    expect(followUpAccessCacheKey("rep-1", false)).not.toBe(
      followUpAccessCacheKey("rep-2", false)
    );
  });
});

describe("resolveCachedFollowUpScopeItems", () => {
  it("derives scoped lists from cached all without a direct scope entry", () => {
    const resolved = resolveCachedFollowUpScopeItems({ all: rows }, "pending", now);
    expect(resolved?.map((r) => r.id)).toEqual(["2", "3", "4"]);
  });

  it("derives scoped lists from all even when a stale direct scope entry exists", () => {
    const resolved = resolveCachedFollowUpScopeItems(
      { all: rows, pending: [rows[2]!] },
      "pending",
      now
    );
    expect(resolved?.map((r) => r.id)).toEqual(["2", "3", "4"]);
  });
});