import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchLeadDetail,
  LeadDetailFetchError,
  leadDetailFetchErrorStatus,
} from "@/lib/leads/lead-detail-query";

describe("fetchLeadDetail", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns null on 404 without throwing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 404 }))
    );
    await expect(fetchLeadDetail("missing", "drawer")).resolves.toBeNull();
  });

  it("throws LeadDetailFetchError with HTTP status on other failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: "Server error" }, { status: 500 })
      )
    );
    await expect(fetchLeadDetail("lead-1", "drawer")).rejects.toMatchObject({
      name: "LeadDetailFetchError",
      message: "Server error",
      status: 500,
    });
    expect(
      leadDetailFetchErrorStatus(
        new LeadDetailFetchError("Server error", 500)
      )
    ).toBe(500);
  });
});