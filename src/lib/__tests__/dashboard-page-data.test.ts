import { describe, expect, it } from "vitest";
import { sumStatusCounts } from "@/lib/dashboard/page-data";

describe("sumStatusCounts", () => {
  it("sums counts for the requested statuses", () => {
    const statusCount = { DRAFT: 2, SENT: 3, VIEWED: 1, ACCEPTED: 4 };
    expect(sumStatusCounts(statusCount, ["SENT", "VIEWED"])).toBe(4);
    expect(sumStatusCounts(statusCount, ["ACCEPTED"])).toBe(4);
    expect(sumStatusCounts(statusCount, ["CLOSED"])).toBe(0);
  });
});