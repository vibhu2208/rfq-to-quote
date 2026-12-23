import { describe, expect, it } from "vitest";
import {
  formatProductGstDisplay,
  formatProductTypeDisplay,
  formatProductUnitListDisplay,
} from "@/lib/product-list-display";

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

  it("normalizes stored GST category codes", () => {
    expect(formatProductGstDisplay({ gstTaxName: "GST18" })).toBe("18%");
    expect(formatProductGstDisplay({ taxCategory: "GST12" })).toBe("12%");
    expect(formatProductGstDisplay({ taxCategory: "GST0" })).toBe("0%");
    expect(formatProductGstDisplay({ gstTaxName: "GST28" })).toBe("28%");
  });

  it("prefers numeric tax rate when GST code disagrees", () => {
    expect(
      formatProductGstDisplay({ taxCategory: "GST18", taxRate: 5 })
    ).toBe("5%");
  });

  it("returns an em dash when no GST data exists", () => {
    expect(formatProductGstDisplay({})).toBe("—");
  });
});

describe("formatProductUnitListDisplay", () => {
  it("normalizes uppercase master units to lowercase catalog style", () => {
    expect(formatProductUnitListDisplay("NOS")).toBe("nos");
    expect(formatProductUnitListDisplay("PCS")).toBe("pcs");
    expect(formatProductUnitListDisplay("nos")).toBe("nos");
  });
});

describe("formatProductTypeDisplay", () => {
  it("maps product type enums to human-readable labels", () => {
    expect(formatProductTypeDisplay("GOODS")).toBe("Goods");
    expect(formatProductTypeDisplay("SERVICE")).toBe("Service");
    expect(formatProductTypeDisplay("SERVICES")).toBe("Services");
  });

  it("passes through unknown values unchanged", () => {
    expect(formatProductTypeDisplay("CUSTOM")).toBe("CUSTOM");
  });
});