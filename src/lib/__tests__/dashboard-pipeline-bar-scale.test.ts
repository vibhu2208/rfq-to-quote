import { describe, expect, it } from "vitest";
import { dashboardPipelineBarWidthPercent } from "@/lib/dashboard/pipeline-bar-scale";

function width(count: number, max = 250) {
  return dashboardPipelineBarWidthPercent(count, max);
}

describe("dashboardPipelineBarWidthPercent", () => {
  it("returns zero for empty stages and preserves order at large max", () => {
    expect(width(0)).toBe(0);
    expect(width(1)).toBeLessThan(width(14));
    expect(width(14)).toBeLessThan(width(250));
    expect(width(14) - width(1)).toBeGreaterThanOrEqual(8);
    expect(width(250)).toBe(100);
  });
});