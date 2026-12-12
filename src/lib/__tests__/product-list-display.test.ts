import { describe, expect, it } from "vitest";
import { formatProductGstDisplay } from "@/lib/product-list-display";

describe("formatProductGstDisplay", () => {
  it("normalizes imported GST tax names", () => {
    expect(formatProductGstDisplay({ gstTaxName: "GST@18%" })).toBe("18%");
    expect(formatProductGstDisplay({ gstTaxName: "GST @ 12 %" })).toBe("12%");
  });

  it("formats manual percent strings and numeric rates", () => {
    expect(formatProductGstDisplay({ gstTaxName: "18%" })).toBe("18%");
    expect(formatProductGstDisplay({ taxRate: 18 })).toBe("18%");
    expect(formatProductGstDisplay({ taxRate: 5.5 })).toBe("5.5%");
  });

  it("returns an em dash when no GST data exists", () => {
    expect(formatProductGstDisplay({})).toBe("—");
  });
});