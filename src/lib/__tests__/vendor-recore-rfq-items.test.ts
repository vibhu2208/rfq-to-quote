import { describe, expect, it } from "vitest";
import { buildOutreachEmail } from "@/lib/vendor-outreach";
import {
  outreachCategoryForRfq,
  resolveVendorRecoreRfqItems,
} from "@/lib/vendor-recore-rfq-items";

const monitorPrinterText =
  "2 x Dell 24 inch monitor, 1 x HP LaserJet printer";

describe("resolveVendorRecoreRfqItems (KAN-292)", () => {
  it("recovers lines from raw text when parsed items are empty stubs", () => {
    const items = resolveVendorRecoreRfqItems({
      parsedSpecs: { items: [{ description: "", quantity: 1, unit: "pcs" }] },
      rawText: monitorPrinterText,
    });
    expect(items.length).toBeGreaterThanOrEqual(2);
    expect(items.map((item) => item.description.toLowerCase()).join(" ")).toMatch(
      /monitor/
    );
  });

  it("keeps outreach category and counts aligned for heuristic RFQs", () => {
    const items = resolveVendorRecoreRfqItems({
      parsedSpecs: { items: [{ description: "", quantity: 1, unit: "pcs" }] },
      rawText: monitorPrinterText,
    });
    const category = outreachCategoryForRfq({
      items,
      vendorCategories: [
        { category: "INTERACTIVE PANELS", subcategory: "General", keywords: [] },
      ],
      rfqCategory: "INTERACTIVE PANELS",
      parsedSpecs: { items: [] },
      rawText: monitorPrinterText,
    });
    expect(category.toLowerCase()).not.toBe("interactive panels");

    const draft = buildOutreachEmail({
      vendorName: "Recore",
      threadRef: "QF-TEST",
      category,
      productKey: "general",
      subject: "RFQ monitors",
      rawText: monitorPrinterText,
      items,
    });
    expect(draft.emailSubject).toContain(`${items.length} item`);
    expect(draft.body).not.toContain("(no structured items");
  });
});