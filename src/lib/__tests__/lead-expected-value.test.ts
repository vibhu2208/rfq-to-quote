import { describe, expect, it } from "vitest";
import {
  LEAD_EXPECTED_VALUE_ERROR,
  leadExpectedValueCreateZod,
  leadExpectedValueFieldError,
  leadExpectedValuePatchZod,
  parseLeadExpectedValueInput,
} from "@/lib/leads/expected-value";

describe("lead expected value validation", () => {
  it("rejects negative and non-finite values in patch schema", () => {
    expect(
      leadExpectedValuePatchZod.safeParse(-1).success
    ).toBe(false);
    expect(
      leadExpectedValuePatchZod.safeParse(Number.NaN).success
    ).toBe(false);
    expect(leadExpectedValuePatchZod.safeParse(0).success).toBe(true);
    expect(leadExpectedValuePatchZod.safeParse(null).success).toBe(true);
    expect(leadExpectedValuePatchZod.safeParse(undefined).success).toBe(true);
  });

  it("rejects negative create values", () => {
    const bad = leadExpectedValueCreateZod.safeParse(-100);
    expect(bad.success).toBe(false);
    if (!bad.success) {
      expect(bad.error.issues[0]?.message).toBe(LEAD_EXPECTED_VALUE_ERROR);
    }
    expect(leadExpectedValueCreateZod.safeParse(42).success).toBe(true);
  });

  it("field error helper matches schema message", () => {
    expect(leadExpectedValueFieldError(-0.01)).toBe(LEAD_EXPECTED_VALUE_ERROR);
    expect(leadExpectedValueFieldError(null)).toBeNull();
    expect(leadExpectedValueFieldError(0)).toBeNull();
  });

  it("parseLeadExpectedValueInput clamps invalid blur input", () => {
    expect(parseLeadExpectedValueInput("")).toEqual({ ok: true, value: null });
    expect(parseLeadExpectedValueInput("-5")).toEqual({ ok: false });
    expect(parseLeadExpectedValueInput("1200")).toEqual({
      ok: true,
      value: 1200,
    });
  });
});