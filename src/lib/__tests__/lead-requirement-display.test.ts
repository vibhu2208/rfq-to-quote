import { describe, expect, it } from "vitest";
import { shouldShowLeadRequirementSubject } from "@/lib/lead-requirement-display";

describe("shouldShowLeadRequirementSubject", () => {
  it("hides when subject equals raw text", () => {
    expect(
      shouldShowLeadRequirementSubject("Need 20 laptops", "Need 20 laptops")
    ).toBe(false);
  });

  it("hides when subject is Lead-prefixed slice of raw text", () => {
    const raw =
      "Need 20 laptops with 16GB RAM for office rollout across branches";
    expect(shouldShowLeadRequirementSubject(`Lead: ${raw.slice(0, 80)}`, raw)).toBe(
      false
    );
  });

  it("shows distinct subject lines", () => {
    expect(
      shouldShowLeadRequirementSubject("Urgent: Server rack quote", "2U servers x 4")
    ).toBe(true);
  });
});