import { describe, expect, it } from "vitest";
import { escapeLikePattern, ilikeSubstringPattern } from "@/lib/like-escape";

describe("escapeLikePattern", () => {
  it("matches telemarketing expectations", () => {
    expect(escapeLikePattern("100%")).toBe("100\\%");
    expect(escapeLikePattern("a_b")).toBe("a\\_b");
    expect(ilikeSubstringPattern("%")).toBe("%\\%%");
  });
});