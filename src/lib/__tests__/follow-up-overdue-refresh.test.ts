import { afterEach, describe, expect, it, vi } from "vitest";

const { updateMany } = vi.hoisted(() => ({
  updateMany: vi.fn().mockResolvedValue({ count: 0 }),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    leadFollowUp: {
      updateMany,
    },
  },
}));

import {
  ensureOverdueFollowUpsFresh,
  resetOverdueFollowUpRefreshThrottleForTest,
} from "@/lib/leads/follow-ups";

describe("ensureOverdueFollowUpsFresh", () => {
  afterEach(() => {
    resetOverdueFollowUpRefreshThrottleForTest();
    updateMany.mockClear();
  });

  it("throttles repeated refresh calls within the interval", async () => {
    await ensureOverdueFollowUpsFresh({ force: true });
    expect(updateMany).toHaveBeenCalledTimes(1);
    await ensureOverdueFollowUpsFresh();
    await ensureOverdueFollowUpsFresh();
    expect(updateMany).toHaveBeenCalledTimes(1);
  });
});