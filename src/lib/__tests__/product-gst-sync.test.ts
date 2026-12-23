import { describe, expect, it } from "vitest";
import {
  formatStandardGstCategoryCode,
  normalizeProductGstForSave,
  parseStandardGstCategoryCode,
  syncProductGstFromCategoryChange,
  syncProductGstFromRatePercent,
} from "@/lib/products/product-gst-sync";

describe("product GST code ↔ rate sync", () => {
  it("formats standard GST codes from slab rates", () => {
    expect(formatStandardGstCategoryCode(18)).toBe("GST18");
    expect(formatStandardGstCategoryCode(5)).toBe("GST5");
    expect(formatStandardGstCategoryCode(0.25)).toBe("GST0.25");
  });

  it("parses standard GST codes back to numeric rates", () => {
    expect(parseStandardGstCategoryCode("GST18")).toBe(18);
    expect(parseStandardGstCategoryCode("gst5")).toBe(5);
    expect(parseStandardGstCategoryCode("GST0.25")).toBe(0.25);
    expect(parseStandardGstCategoryCode("EXEMPT")).toBeNull();
  });

  it("syncs GST code when the rate percent changes", () => {
    expect(syncProductGstFromRatePercent(18)).toEqual({
      taxRate: 18,
      taxCategory: "GST18",
    });
    expect(syncProductGstFromRatePercent(5)).toEqual({
      taxRate: 5,
      taxCategory: "GST5",
    });
  });

  it("syncs GST rate when a standard GST code is edited", () => {
    expect(syncProductGstFromCategoryChange("GST5", 18)).toEqual({
      taxRate: 5,
      taxCategory: "GST5",
    });
  });

  it("keeps custom GST labels but retains the current rate", () => {
    expect(syncProductGstFromCategoryChange("GST@18%", 18)).toEqual({
      taxRate: 18,
      taxCategory: "GST@18%",
    });
  });

  it("normalizes save payloads with rate winning on conflict", () => {
    expect(normalizeProductGstForSave(5, "GST18")).toEqual({
      taxRate: 5,
      taxCategory: "GST5",
    });
  });
});