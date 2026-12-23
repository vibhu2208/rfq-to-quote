import { describe, expect, it } from "vitest";
import {
  followUpScopeFetchUsesSilentRevalidate,
  followUpScopeShowsUpdatingLabel,
} from "@/lib/leads/follow-up-scope-fetch";

const now = new Date("2026-06-15T12:00:00.000Z");
const rows = [
  { id: "1", status: "PENDING", dueAt: "2026-06-15T14:00:00.000Z" },
];

describe("follow-up scope fetch UX", () => {
  it("only shows Updating when rows are on screen", () => {
    expect(followUpScopeShowsUpdatingLabel(true, 3)).toBe(true);
    expect(followUpScopeShowsUpdatingLabel(true, 0)).toBe(false);
    expect(followUpScopeShowsUpdatingLabel(false, 3)).toBe(false);
  });

  it("uses silent revalidate when a scope can be derived from cache", () => {
    expect(
      followUpScopeFetchUsesSilentRevalidate({ today: rows }, "today", now)
    ).toBe(true);
    expect(
      followUpScopeFetchUsesSilentRevalidate({ all: rows }, "pending", now)
    ).toBe(true);
    expect(
      followUpScopeFetchUsesSilentRevalidate({}, "overdue", now)
    ).toBe(false);
  });
});