import { describe, expect, it } from "vitest";
import { shiftLeadStageCounts } from "@/lib/leads/stage-counts";

describe("shiftLeadStageCounts", () => {
  it("moves one count from fromStage to toStage", () => {
    expect(
      shiftLeadStageCounts(
        { NEW_LEAD: 3, QUALIFIED: 2 },
        "NEW_LEAD",
        "QUALIFIED"
      )
    ).toEqual({ NEW_LEAD: 2, QUALIFIED: 3 });
  });

  it("returns the same object reference when stages are equal", () => {
    const counts = { NEW_LEAD: 1 };
    expect(shiftLeadStageCounts(counts, "NEW_LEAD", "NEW_LEAD")).toBe(counts);
  });

  it("returns the same object reference when toStage is empty", () => {
    const counts = { NEW_LEAD: 1 };
    expect(shiftLeadStageCounts(counts, "NEW_LEAD", "")).toBe(counts);
    expect(shiftLeadStageCounts(counts, "NEW_LEAD", null)).toBe(counts);
    expect(shiftLeadStageCounts(counts, "NEW_LEAD", undefined)).toBe(counts);
  });

  it("clamps fromStage at zero when missing or already zero", () => {
    expect(
      shiftLeadStageCounts({ OTHER: 5 }, "NEW_LEAD", "QUALIFIED")
    ).toEqual({ OTHER: 5, NEW_LEAD: 0, QUALIFIED: 1 });
    expect(
      shiftLeadStageCounts({ NEW_LEAD: 0 }, "NEW_LEAD", "QUALIFIED")
    ).toEqual({ NEW_LEAD: 0, QUALIFIED: 1 });
  });

  it("increments a new toStage from zero", () => {
    expect(shiftLeadStageCounts({}, "NEW_LEAD", "WON")).toEqual({
      NEW_LEAD: 0,
      WON: 1,
    });
  });

  it("increments toStage when fromStage is omitted", () => {
    expect(shiftLeadStageCounts({ QUALIFIED: 4 }, undefined, "WON")).toEqual({
      QUALIFIED: 4,
      WON: 1,
    });
  });

  it("does not mutate the input object", () => {
    const input = { A: 2, B: 1 };
    const result = shiftLeadStageCounts(input, "A", "B");
    expect(result).toEqual({ A: 1, B: 2 });
    expect(input).toEqual({ A: 2, B: 1 });
    expect(result).not.toBe(input);
  });
});