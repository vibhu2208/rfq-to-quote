import { describe, expect, it } from "vitest";
import {
  formatLeadExtractedRfqLineCount,
  formatLeadRequirementQtyPill,
  leadExtractedRfqLineCount,
  leadExtractedRfqLineCountForDisplay,
  leadRequirementQtyPillLabel,
  leadRequirementRawTextForDisplay,
  shouldShowLeadRequirementQtyPill,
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

describe("lead requirement qty pill", () => {
  it("shouldShowLeadRequirementQtyPill is only true for a single line", () => {
    expect(shouldShowLeadRequirementQtyPill(0)).toBe(false);
    expect(shouldShowLeadRequirementQtyPill(1)).toBe(true);
    expect(shouldShowLeadRequirementQtyPill(2)).toBe(false);
    expect(shouldShowLeadRequirementQtyPill(3)).toBe(false);
  });

  it("formatLeadRequirementQtyPill labels positive quantities", () => {
    expect(formatLeadRequirementQtyPill(2)).toBe("Qty 2");
    expect(formatLeadRequirementQtyPill(0)).toBeNull();
  });

  it("hides lead-level qty when multiple extracted items exist (L-2026-00083 style)", () => {
    const lead = {
      parsedSpecs: {
        quantity: 2,
        items: [
          { description: "2MP Dome Camera", quantity: 2, unit: "pcs" },
          { description: "8CH HD DVR", quantity: 1, unit: "pcs" },
          { description: "Outdoor bullet camera", quantity: 1, unit: "pcs" },
        ],
      },
      rawText: "2MP Dome Camera x 2\n8CH HD DVR x 1\nOutdoor bullet camera x 1",
      extractedRfqLineCount: 3,
    };
    expect(leadRequirementQtyPillLabel(lead)).toBeNull();
  });

  it("shows lead-level qty for single-item leads", () => {
    expect(
      leadRequirementQtyPillLabel({
        parsedSpecs: {
          quantity: 4,
          items: [{ description: "Office laptop", quantity: 4, unit: "pcs" }],
        },
        rawText: "Office laptop x 4",
        extractedRfqLineCount: 1,
      })
    ).toBe("Qty 4");
  });
});

describe("leadRequirementRawTextForDisplay", () => {
  const multiLine =
    "2MP Dome Camera x 2\n8CH HD DVR x 1\nCAT6 cable 305m box x 1\nQty: 2";

  it("strips standalone Qty line for multi-item leads (L-2026-00083 style)", () => {
    const lead = {
      parsedSpecs: {
        quantity: 2,
        items: [
          { description: "2MP Dome Camera", quantity: 2, unit: "pcs" },
          { description: "8CH HD DVR", quantity: 1, unit: "pcs" },
          { description: "CAT6 cable 305m box", quantity: 1, unit: "box" },
          { description: "Qty", quantity: 2, unit: "pcs" },
        ],
      },
      rawText: multiLine,
    };
    expect(leadRequirementRawTextForDisplay(lead)).toBe(
      "2MP Dome Camera x 2\n8CH HD DVR x 1\nCAT6 cable 305m box x 1"
    );
    expect(leadExtractedRfqLineCount(lead)).toBe(3);
  });

  it("keeps Qty line on single-item requirements", () => {
    expect(
      leadRequirementRawTextForDisplay({
        parsedSpecs: { quantity: 3, items: [{ description: "Patch panel", quantity: 3, unit: "pcs" }] },
        rawText: "Patch panel\nQty: 3",
      })
    ).toBe("Patch panel\nQty: 3");
  });
});