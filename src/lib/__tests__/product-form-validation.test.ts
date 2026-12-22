import { describe, expect, it } from "vitest";
import {
  parseProductGstRatePercent,
  parseProductNonNegativeNumber,
  productFormFieldErrors,
  productFormIsValid,
  productGstRateFieldError,
  productHsnFieldError,
  productNonNegativeFieldError,
} from "@/lib/products/product-form-validation";

const baseForm = {
  hsnCode: "85072000",
  taxRate: "18",
  mrp: "100",
  basePrice: "80",
  offerPrice: "90",
  lastPrice: "85",
  openingQty: "0",
  openingUnitCost: "0",
};

describe("productHsnFieldError", () => {
  it("ignores empty code", () => {
    expect(productHsnFieldError("")).toBeNull();
  });

  it("accepts 4, 6, and 8 digit HSN", () => {
    expect(productHsnFieldError("8471")).toBeNull();
    expect(productHsnFieldError("850720")).toBeNull();
    expect(productHsnFieldError("85072000")).toBeNull();
  });

  it("rejects invalid lengths like 12", () => {
    expect(productHsnFieldError("12")).toMatch(/4, 6, or 8 digits/i);
  });
});

describe("productGstRateFieldError", () => {
  it("accepts Indian GST slabs", () => {
    for (const slab of ["0", "0.25", "3", "5", "12", "18", "28"] as const) {
      expect(productGstRateFieldError(slab)).toBeNull();
    }
    expect(productGstRateFieldError(0)).toBeNull();
    expect(productGstRateFieldError(0.25)).toBeNull();
    expect(productGstRateFieldError(28)).toBeNull();
  });

  it("rejects non-slab and malformed values", () => {
    expect(productGstRateFieldError("17")).toMatch(/0, 0.25/);
    expect(productGstRateFieldError("-5")).toMatch(/0, 0.25/);
    expect(productGstRateFieldError("1e3")).toMatch(/0, 0.25/);
    expect(productGstRateFieldError("150")).toMatch(/0, 0.25/);
    expect(productGstRateFieldError("abc")).toMatch(/0, 0.25/);
    expect(productGstRateFieldError("")).toMatch(/valid GST rate/i);
    expect(productGstRateFieldError(17)).toMatch(/0, 0.25/);
    expect(productGstRateFieldError(-1)).toMatch(/0, 0.25/);
    expect(productGstRateFieldError(29)).toMatch(/0, 0.25/);
  });
});

describe("parseProductGstRatePercent", () => {
  it("parses valid slabs for API payloads", () => {
    expect(parseProductGstRatePercent("18")).toBe(18);
    expect(parseProductGstRatePercent("0.25")).toBe(0.25);
  });

  it("maps invalid input to zero", () => {
    expect(parseProductGstRatePercent("-5")).toBe(0);
    expect(parseProductGstRatePercent("1e3")).toBe(0);
  });
});

describe("parseProductNonNegativeNumber", () => {
  it("treats blank optional fields as zero for API payloads", () => {
    expect(parseProductNonNegativeNumber("")).toBe(0);
    expect(parseProductNonNegativeNumber("   ")).toBe(0);
  });

  it("parses non-negative numbers", () => {
    expect(parseProductNonNegativeNumber("0")).toBe(0);
    expect(parseProductNonNegativeNumber("12.5")).toBe(12.5);
  });

  it("maps invalid input to zero", () => {
    expect(parseProductNonNegativeNumber("abc")).toBe(0);
    expect(parseProductNonNegativeNumber("-3")).toBe(0);
  });
});

describe("productNonNegativeFieldError", () => {
  it("rejects negative string input including -5", () => {
    expect(productNonNegativeFieldError("-5", "MRP")).toBe("Must be 0 or greater");
    expect(productNonNegativeFieldError("-", "MRP")).toBe("Must be 0 or greater");
  });

  it("accepts zero, positive, and empty values", () => {
    expect(productNonNegativeFieldError("", "MRP")).toBeNull();
    expect(productNonNegativeFieldError("0", "MRP")).toBeNull();
    expect(productNonNegativeFieldError("500", "MRP")).toBeNull();
  });
});

describe("productFormFieldErrors", () => {
  it("aggregates HSN, GST slab, and price field errors", () => {
    const errors = productFormFieldErrors(
      {
        ...baseForm,
        hsnCode: "12",
        taxRate: "17",
        mrp: "-1",
      },
      { includeOpening: true }
    );
    expect(errors.hsnCode).toBeTruthy();
    expect(errors.taxRate).toBeTruthy();
    expect(errors.mrp).toBeTruthy();
    expect(productFormIsValid(baseForm, { includeOpening: true })).toBe(true);
  });
});