import type { DashboardPageDataJson } from "@/lib/dashboard/json";

export const DASHBOARD_CLIENT_CACHE_TTL_MS = 60_000;

type DashboardClientCacheEntry = {
  data: DashboardPageDataJson;
  fetchedAt: number;
};

let dashboardClientCache: DashboardClientCacheEntry | null = null;

export function readDashboardClientCache(
  now = Date.now()
): DashboardPageDataJson | null {
  if (!dashboardClientCache) return null;
  if (now - dashboardClientCache.fetchedAt > DASHBOARD_CLIENT_CACHE_TTL_MS) {
    dashboardClientCache = null;
    return null;
  }
  return dashboardClientCache.data;
}

export function writeDashboardClientCache(
  data: DashboardPageDataJson,
  fetchedAt = Date.now()
): void {
  dashboardClientCache = { data, fetchedAt };
}

export function clearDashboardClientCache(): void {
  dashboardClientCache = null;
}

/** Test-only. */
export function __dashboardClientCacheForTests(): DashboardClientCacheEntry | null {
  return dashboardClientCache;
}

export function __resetDashboardClientCacheForTests(): void {
  dashboardClientCache = null;
}