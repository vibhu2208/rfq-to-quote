import { describe, expect, it } from "vitest";
import { leadsDateFilterPending } from "@/lib/leads/date-scope-pending";

describe("leadsDateFilterPending", () => {
  it("shows pending when chip scope differs from displayed data", () => {
    expect(
      leadsDateFilterPending("last7||", "all||", "last7||")
    ).toBe(true);
  });

  it("clears when displayed scope matches pending selection", () => {
    expect(
      leadsDateFilterPending("last7||", "last7||", "last7||")
    ).toBe(false);
  });

  it("is pending immediately after click before displayed scope updates", () => {
    expect(leadsDateFilterPending("today||", "all||", "today||")).toBe(true);
  });
});