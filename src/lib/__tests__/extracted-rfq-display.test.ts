import { describe, expect, it } from "vitest";
import {
  formatLeadExtractedRfqLineCount,
  leadExtractedRfqLineCount,
  leadExtractedRfqLineCountForDisplay,
} from "@/lib/leads/extracted-rfq-display";

describe("lead extracted RFQ line count", () => {
  const fullText =
    "2MP Dome Camera x 2\n8CH HD DVR x 1\nQty: 2\nOutdoor bullet camera x 1";

  it("counts via extractRfqItems (ignores standalone Qty lines)", () => {
    expect(
      leadExtractedRfqLineCount({
        parsedSpecs: {
          items: [
            { description: "2MP Dome Camera", quantity: 2, unit: "pcs" },
            { description: "8CH HD DVR", quantity: 1, unit: "pcs" },
            { description: "Qty", quantity: 2, unit: "pcs" },
          ],
        },
        rawText: fullText,
      })
    ).toBe(3);
  });

  it("formatLeadExtractedRfqLineCount pluralizes", () => {
    expect(formatLeadExtractedRfqLineCount(1)).toBe("1 line");
    expect(formatLeadExtractedRfqLineCount(4)).toBe("4 lines");
    expect(formatLeadExtractedRfqLineCount(0)).toBeNull();
  });

  it("uses server count on placeholder rows without parsedSpecs", () => {
    const truncated = fullText.slice(0, 40);
    expect(
      leadExtractedRfqLineCountForDisplay({
        parsedSpecs: null,
        rawText: truncated,
        extractedRfqLineCount: 3,
      })
    ).toBe(3);
  });

  it("recomputes from full detail once parsedSpecs is present", () => {
    expect(
      leadExtractedRfqLineCountForDisplay({
        parsedSpecs: { items: [{ description: "A", quantity: 1, unit: "pcs" }] },
        rawText: fullText,
        extractedRfqLineCount: 99,
      })
    ).toBe(3);
  });
});