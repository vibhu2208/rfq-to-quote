import { describe, expect, it } from "vitest";
import {
  formatNextQuoteNumber,
  quoteNumberSuffix,
  quoteNumberYearUpperBound,
} from "@/lib/quotes";

describe("quote number suffix lookup", () => {
  it("builds an upper bound for the calendar year prefix", () => {
    expect(quoteNumberYearUpperBound("Q-2026-")).toBe("Q-2027-");
  });

  it("parses the trailing sequence from a quote number", () => {
    expect(quoteNumberSuffix("Q-2026-0042")).toBe(42);
    expect(quoteNumberSuffix("Q-2026-9999")).toBe(9999);
  });

  it("formats the next number after the parsed suffix", () => {
    expect(formatNextQuoteNumber("Q-2026-", quoteNumberSuffix("Q-2026-0017"))).toBe(
      "Q-2026-0018"
    );
  });
});