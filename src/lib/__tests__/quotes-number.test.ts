import { describe, expect, it } from "vitest";
import { formatNextQuoteNumber } from "@/lib/quotes";

describe("formatNextQuoteNumber", () => {
  it("starts at 0001 when no prior quote exists", () => {
    expect(formatNextQuoteNumber("Q-2026-", null)).toBe("Q-2026-0001");
    expect(formatNextQuoteNumber("Q-2026-", undefined)).toBe("Q-2026-0001");
  });

  it("increments the max suffix for the year prefix", () => {
    expect(formatNextQuoteNumber("Q-2026-", 17)).toBe("Q-2026-0018");
    expect(formatNextQuoteNumber("Q-2026-", 9999)).toBe("Q-2026-10000");
  });
});