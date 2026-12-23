import { afterEach, describe, expect, it } from "vitest";
import {
  __resetDashboardClientCacheForTests,
  DASHBOARD_CLIENT_CACHE_TTL_MS,
  readDashboardClientCache,
  writeDashboardClientCache,
} from "@/lib/dashboard/client-cache";
import type { DashboardPageDataJson } from "@/lib/dashboard/json";

const sample = {
  now: "2026-01-01T00:00:00.000Z",
  monthStart: "2026-01-01T00:00:00.000Z",
  productCount: 1,
} as DashboardPageDataJson;

describe("dashboard client cache", () => {
  afterEach(() => {
    __resetDashboardClientCacheForTests();
  });

  it("returns data within TTL and expires afterwards", () => {
    const t0 = 1_000_000;
    writeDashboardClientCache(sample, t0);
    expect(readDashboardClientCache(t0 + 1)).toEqual(sample);
    expect(
      readDashboardClientCache(t0 + DASHBOARD_CLIENT_CACHE_TTL_MS + 1)
    ).toBeNull();
  });
});