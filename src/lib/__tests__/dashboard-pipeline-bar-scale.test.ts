import { describe, expect, it } from "vitest";
import { dashboardPipelineBarWidthPercent } from "@/lib/dashboard/pipeline-bar-scale";

function width(count: number, max = 250) {
  return dashboardPipelineBarWidthPercent(count, max);
}

describe("dashboardPipelineBarWidthPercent", () => {
  it("returns zero for empty stages and scales linearly to max count", () => {
    expect(width(0)).toBe(0);
    expect(width(1)).toBeCloseTo((1 / 250) * 100, 5);
    expect(width(14)).toBeCloseTo((14 / 250) * 100, 5);
    expect(width(1, 14)).toBeCloseTo((1 / 14) * 100, 5);
    expect(width(14, 14)).toBe(100);
    expect(width(250)).toBe(100);
  });
});