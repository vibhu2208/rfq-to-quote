import { describe, expect, it } from "vitest";
import { collectRfqWorkspaceProductIds } from "@/lib/rfq-inventory-ids";

function match(id: string) {
  return { product: { id } };
}

describe("collectRfqWorkspaceProductIds", () => {
  it("dedupes ids from matches, selections, and extras", () => {
    const ids = collectRfqWorkspaceProductIds({
      matches: [match("a"), match("b")],
      itemMatches: [{ matches: [match("b"), match("c")] }],
      extraMatchesByLine: { 1: [match("d")] },
      lineSelection: { 1: "e" },
      productSelections: {
        selectedIds: ["f"],
        lineSelection: { "2": "g" },
        extras: [{ product: { id: "h" } }],
      },
    });
    expect(ids.sort()).toEqual(
      ["a", "b", "c", "d", "e", "f", "g", "h"].sort()
    );
  });
});