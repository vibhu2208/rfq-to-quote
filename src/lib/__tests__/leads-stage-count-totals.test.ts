import { describe, expect, it } from "vitest";
import {
  leadsWorkbenchTotalAllLabel,
  sumLeadStageCounts,
} from "@/lib/leads/stage-count-totals";

describe("sumLeadStageCounts", () => {
  it("sums only known lead stages", () => {
    expect(
      sumLeadStageCounts({
        NEW_LEAD: 10,
        DISQUALIFIED: 1,
        UNKNOWN: 99,
      })
    ).toBe(11);
  });
});

describe("leadsWorkbenchTotalAllLabel", () => {
  it("prefers stage totals when counts are ready", () => {
    expect(
      leadsWorkbenchTotalAllLabel({
        stageCounts: { NEW_LEAD: 3, DISQUALIFIED: 1 },
        listTotal: 2,
        countsReady: true,
      })
    ).toBe(4);
  });

  it("falls back to list total while counts load", () => {
    expect(
      leadsWorkbenchTotalAllLabel({
        stageCounts: {},
        listTotal: 140,
        countsReady: false,
      })
    ).toBe(140);
  });
});