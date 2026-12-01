import { describe, expect, it } from "vitest";
import { stableSortedProductIdsKey } from "@/lib/rfq/query";

describe("stableSortedProductIdsKey", () => {
  it("dedupes and sorts product ids for React Query keys", () => {
    expect(stableSortedProductIdsKey(["b", "a", "a", ""])).toBe("a,b");
    expect(stableSortedProductIdsKey(["b", "a"])).toBe(
      stableSortedProductIdsKey(["a", "b"])
    );
  });
});