import { describe, expect, it } from "vitest";

/** Mirrors vendors page fetch guard: only the latest request may clear loading. */
export function vendorsLoadSettles(requestId: number, currentId: number) {
  return requestId === currentId;
}

describe("vendors list fetch guards", () => {
  it("does not settle loading when a newer request superseded this one", () => {
    expect(vendorsLoadSettles(1, 2)).toBe(false);
    expect(vendorsLoadSettles(2, 2)).toBe(true);
  });
});