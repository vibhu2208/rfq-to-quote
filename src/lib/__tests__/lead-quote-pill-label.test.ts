import { describe, expect, it } from "vitest";
import {
  dedupeLeadQuotePillTokens,
  formatLeadQuotePillSubtitle,
} from "@/lib/leads/quote-pill-label";

const money = (n: number) => `₹${n.toFixed(0)}`;

describe("formatLeadQuotePillSubtitle", () => {
  it("does not duplicate DRAFT with a lowercase draft suffix", () => {
    expect(
      formatLeadQuotePillSubtitle(
        {
          status: "DRAFT",
          sentAt: null,
          grandTotal: 0,
          version: 1,
        },
        money
      )
    ).toBe("DRAFT");
  });

  it("keeps version when draft and version > 1", () => {
    expect(
      formatLeadQuotePillSubtitle(
        {
          status: "DRAFT",
          sentAt: null,
          grandTotal: 0,
          version: 6,
        },
        money
      )
    ).toBe("DRAFT · v6");
  });

  it("includes amount for sent non-draft quotes", () => {
    expect(
      formatLeadQuotePillSubtitle(
        {
          status: "SENT",
          sentAt: "2026-01-01T00:00:00.000Z",
          grandTotal: 12000,
          version: 2,
        },
        money
      )
    ).toBe("SENT · ₹12000 · v2");
  });

  it("dedupes case-insensitive repeated tokens", () => {
    expect(dedupeLeadQuotePillTokens(["DRAFT", "draft", "v6"])).toEqual([
      "DRAFT",
      "v6",
    ]);
  });
});