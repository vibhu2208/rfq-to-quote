import { describe, expect, it } from "vitest";
import {
  GST_RETURN_PERIOD_PATTERN,
  isValidGstReturnPeriod,
} from "@/lib/accounting/gst-return-period";

describe("GST return period", () => {
  it("matches the strict YYYY-MM month pattern", () => {
    expect(GST_RETURN_PERIOD_PATTERN.test("2024-01")).toBe(true);
    expect(GST_RETURN_PERIOD_PATTERN.test("2024-09")).toBe(true);
    expect(GST_RETURN_PERIOD_PATTERN.test("2024-12")).toBe(true);
    expect(GST_RETURN_PERIOD_PATTERN.test("2024-00")).toBe(false);
    expect(GST_RETURN_PERIOD_PATTERN.test("2024-13")).toBe(false);
    expect(GST_RETURN_PERIOD_PATTERN.test("2024-1")).toBe(false);
    expect(GST_RETURN_PERIOD_PATTERN.test("24-01")).toBe(false);
    expect(GST_RETURN_PERIOD_PATTERN.test("2024/01")).toBe(false);
  });

  it("validates via isValidGstReturnPeriod", () => {
    expect(isValidGstReturnPeriod("2025-03")).toBe(true);
    expect(isValidGstReturnPeriod("2025-3")).toBe(false);
    expect(isValidGstReturnPeriod("")).toBe(false);
  });
});