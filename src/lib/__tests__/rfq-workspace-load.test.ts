import { describe, expect, it } from "vitest";
import { workspaceMatchNeedsRawText } from "@/lib/rfq-workspace-load";

describe("workspaceMatchNeedsRawText", () => {
  it("returns false when parsedSpecs already has items", () => {
    expect(
      workspaceMatchNeedsRawText({
        items: [{ description: "9U rack", quantity: 1, unit: "pcs" }],
      })
    ).toBe(false);
  });

  it("returns true when specs yield no requirements", () => {
    expect(workspaceMatchNeedsRawText({})).toBe(true);
    expect(workspaceMatchNeedsRawText(null)).toBe(true);
  });
});