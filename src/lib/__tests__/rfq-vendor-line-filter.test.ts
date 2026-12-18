import { describe, expect, it } from "vitest";
import {
  filterVendorMatchesForRfqLine,
  formatVendorMatchedLinesLabel,
  vendorMatchesRfqLine,
} from "@/lib/rfq-vendor-line-filter";

const networkingVendor = {
  vendor: { id: "net-1", name: "NET VENDOR" },
  matchedLines: [
    {
      lineNumber: 1,
      description: "16-port unmanaged switch",
      quantity: 1,
      unit: "pcs",
      unitPrice: null,
      lineTotal: null,
      productKey: "networking-switch",
    },
  ],
};

const tftVendor = {
  vendor: { id: "tft-1", name: "ADEPT IT SOLUTIONS" },
  matchedLines: [
    {
      lineNumber: 5,
      description: "TFT monitor",
      quantity: 1,
      unit: "pcs",
      unitPrice: null,
      lineTotal: null,
      productKey: "tft",
    },
    {
      lineNumber: 6,
      description: "TFT monitor",
      quantity: 1,
      unit: "pcs",
      unitPrice: null,
      lineTotal: null,
      productKey: "tft",
    },
  ],
};

const matches = [networkingVendor, tftVendor];

describe("rfq vendor line filter", () => {
  it("excludes TFT vendors on other lines when line 1 switch is selected", () => {
    expect(vendorMatchesRfqLine(tftVendor, 1)).toBe(false);
    expect(vendorMatchesRfqLine(networkingVendor, 1)).toBe(true);
    const forLine1 = filterVendorMatchesForRfqLine(matches, 1);
    expect(forLine1.map((m) => m.vendor.id)).toEqual(["net-1"]);
  });

  it("preserves caller match subtype (e.g. vendor.email) when filtering", () => {
    const withEmail = [
      {
        ...networkingVendor,
        vendor: { ...networkingVendor.vendor, email: "net@vendor.example" },
      },
    ];
    const filtered = filterVendorMatchesForRfqLine(withEmail, 1);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].vendor.email).toBe("net@vendor.example");
  });

  it("includes all vendors when filtering for all-line context is not applied", () => {
    expect(matches.length).toBe(2);
    expect(filterVendorMatchesForRfqLine(matches, 5).map((m) => m.vendor.id)).toEqual([
      "tft-1",
    ]);
  });

  it("keeps manually added vendors on the focused line", () => {
    const manual = {
      vendor: { id: "manual-1", name: "Manual Co" },
      matchedKeywords: ["manual"],
      matchedLines: [{ lineNumber: 3, description: "Cable", quantity: 1, unit: "m", unitPrice: null, lineTotal: null, productKey: "cable" }],
    };
    expect(vendorMatchesRfqLine(manual, 1)).toBe(true);
  });

  it("formats multi-line labels", () => {
    expect(formatVendorMatchedLinesLabel([5, 6])).toBe("Lines 5, 6");
    expect(formatVendorMatchedLinesLabel([1])).toBe("Line 1");
  });
});