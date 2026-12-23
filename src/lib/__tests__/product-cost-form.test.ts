import { describe, expect, it } from "vitest";
import {
  parseProductOptionalCost,
  productCostFormValue,
  productCostPatchDecision,
  productCostIsStored,
} from "@/lib/products/product-cost-form";
import {
  buildProductCreatePayload,
  buildProductPatchPayload,
} from "@/lib/products/product-form-payload";

const baseForm = {
  code: "X1",
  name: "Widget",
  description: "",
  unit: "nos",
  productType: "GOODS" as const,
  category: "",
  brand: "",
  hsnCode: "",
  mrp: "",
  basePrice: "",
  offerPrice: "0",
  lastPrice: "",
  taxRate: "18",
  taxCategory: "GST18",
  active: true,
  openingQty: "",
  openingUnitCost: "",
};

describe("productCostFormValue", () => {
  it("prefills blank for unset/null/zero storage", () => {
    expect(productCostFormValue(null)).toBe("");
    expect(productCostFormValue(undefined)).toBe("");
    expect(productCostFormValue(0)).toBe("");
  });

  it("prefills positive stored cost", () => {
    expect(productCostFormValue(120)).toBe("120");
    expect(productCostIsStored(120)).toBe(true);
  });
});

describe("parseProductOptionalCost", () => {
  it("maps blank to null and explicit zero to 0", () => {
    expect(parseProductOptionalCost("")).toBeNull();
    expect(parseProductOptionalCost("   ")).toBeNull();
    expect(parseProductOptionalCost("0")).toBe(0);
    expect(parseProductOptionalCost("12.5")).toBe(12.5);
  });
});

describe("productCostPatchDecision", () => {
  it("omits basePrice when still unset", () => {
    expect(productCostPatchDecision("", 0)).toEqual({ action: "omit" });
    expect(productCostPatchDecision("", null)).toEqual({ action: "omit" });
  });

  it("sends null when clearing a previously set cost", () => {
    expect(productCostPatchDecision("", 80)).toEqual({
      action: "set",
      value: null,
    });
  });
});

describe("buildProductSavePayload cost fields", () => {
  it("create payload stores 0 when cost left blank", () => {
    const payload = buildProductCreatePayload(baseForm);
    expect(payload.basePrice).toBe(0);
  });

  it("patch payload omits basePrice for unrelated edits when cost unset", () => {
    const payload = buildProductPatchPayload(
      { ...baseForm, name: "Renamed only" },
      0
    );
    expect(payload).not.toHaveProperty("basePrice");
    expect(payload.name).toBe("Renamed only");
  });

  it("patch payload keeps explicit zero cost", () => {
    const payload = buildProductPatchPayload(
      { ...baseForm, basePrice: "0" },
      0
    );
    expect(payload.basePrice).toBe(0);
  });
});