import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown) => fn,
  revalidateTag: vi.fn(),
}));

describe("dashboard stats cache", () => {
  it("revalidateDashboardStats calls revalidateTag with the dashboard tag", async () => {
    const { revalidateTag } = await import("next/cache");
    const { DASHBOARD_STATS_TAG, revalidateDashboardStats } = await import(
      "@/lib/dashboard/stats-cache"
    );
    revalidateDashboardStats();
    expect(revalidateTag).toHaveBeenCalledWith(DASHBOARD_STATS_TAG, { expire: 0 });
  });
});