import { describe, expect, it } from "vitest";
import {
  dashboardFetchUsesSilentRevalidate,
  dashboardShowsFullSkeleton,
  dashboardViewIsBusy,
} from "@/lib/dashboard/fetch-ux";

describe("dashboard fetch UX", () => {
  it("uses silent revalidate when warm cache or server initial exists", () => {
    expect(dashboardFetchUsesSilentRevalidate(true)).toBe(true);
    expect(dashboardFetchUsesSilentRevalidate(false)).toBe(false);
    expect(dashboardFetchUsesSilentRevalidate(false, true)).toBe(true);
  });

  it("shows full skeleton only on cold load", () => {
    expect(dashboardShowsFullSkeleton(true, false)).toBe(true);
    expect(dashboardShowsFullSkeleton(true, true)).toBe(false);
    expect(dashboardShowsFullSkeleton(false, false)).toBe(false);
  });

  it("dims the view while revalidating with data", () => {
    expect(dashboardViewIsBusy(true, true)).toBe(true);
    expect(dashboardViewIsBusy(true, false)).toBe(false);
    expect(dashboardViewIsBusy(false, true)).toBe(false);
  });
});