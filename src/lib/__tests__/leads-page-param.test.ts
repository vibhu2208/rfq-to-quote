import { describe, expect, it } from "vitest";
import {
  LEADS_PAGE_SIZE,
  clampLeadsPageIndex,
  leadsWorkbenchUrlPageClamp,
  parseLeadsPageParam,
} from "@/lib/leads/query";

describe("parseLeadsPageParam", () => {
  it("treats page as 0-based", () => {
    expect(parseLeadsPageParam(null)).toBe(0);
    expect(parseLeadsPageParam("0")).toBe(0);
    expect(parseLeadsPageParam("1")).toBe(1);
    expect(parseLeadsPageParam("2.7")).toBe(2);
    expect(parseLeadsPageParam("x")).toBe(0);
  });
});

describe("clampLeadsPageIndex", () => {
  it("clamps out-of-range pages against total rows", () => {
    const total = 42;
    expect(clampLeadsPageIndex(1, total, LEADS_PAGE_SIZE)).toBe(0);
    expect(clampLeadsPageIndex(99, total, LEADS_PAGE_SIZE)).toBe(0);
    expect(clampLeadsPageIndex(0, total, LEADS_PAGE_SIZE)).toBe(0);
  });

  it("keeps a valid later page when total spans multiple pages", () => {
    const total = 120;
    expect(clampLeadsPageIndex(1, total, LEADS_PAGE_SIZE)).toBe(1);
  });
});

describe("leadsWorkbenchUrlPageClamp", () => {
  it("returns clamped index for stale high ?page= values (138 rows → page index 2)", () => {
    expect(leadsWorkbenchUrlPageClamp("999", 138, LEADS_PAGE_SIZE)).toBe(2);
    expect(leadsWorkbenchUrlPageClamp("2", 138, LEADS_PAGE_SIZE)).toBeNull();
  });
});