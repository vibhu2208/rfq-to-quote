import { describe, expect, it } from "vitest";
import { quoteListHeaderCountLabel } from "@/lib/quote-list";

describe("quoteListHeaderCountLabel", () => {
  it("shows filtered count against scope total when filters are active", () => {
    expect(quoteListHeaderCountLabel(true, 14, 266)).toBe("14 of 266 quotes");
  });

  it("shows only scope total when unfiltered", () => {
    expect(quoteListHeaderCountLabel(false, 266, 266)).toBe("266 quotes");
  });

  it("shows scope total when filters match every quote", () => {
    expect(quoteListHeaderCountLabel(true, 266, 266)).toBe("266 quotes");
  });
});