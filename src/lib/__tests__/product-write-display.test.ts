import { describe, expect, it } from "vitest";
import {
  productListMrpValue,
  productListOfferValue,
} from "@/lib/product-list-display";
import {
  productCreateBodySchema,
  productMrpForStorage,
  productPatchBodySchema,
  productPatchPrismaData,
  productTaxRateBoundsError,
  productWriteMrpAndOffer,
} from "@/lib/product-write-fields";

describe("productTaxRateBoundsError", () => {
  it("accepts valid GST slabs (0, 18, 28)", () => {
    expect(productTaxRateBoundsError(0)).toBeNull();
    expect(productTaxRateBoundsError(18)).toBeNull();
    expect(productTaxRateBoundsError(28)).toBeNull();
  });

  it("rejects non-slab rates (-1, 17, 101)", () => {
    expect(productTaxRateBoundsError(-1)).toMatch(/0, 0.25/);
    expect(productTaxRateBoundsError(17)).toMatch(/0, 0.25/);
    expect(productTaxRateBoundsError(101)).toMatch(/0, 0.25/);
  });

  it("ignores null and undefined", () => {
    expect(productTaxRateBoundsError(null)).toBeNull();
    expect(productTaxRateBoundsError(undefined)).toBeNull();
  });
});

describe("product create/patch taxRate (GST rate %) validation", () => {
  const baseCreate = {
    code: "GST1",
    name: "Item",
    basePrice: 100,
    offerPrice: 100,
  };

  it("accepts taxRate 0, 18, and 28 on create", () => {
    for (const taxRate of [0, 18, 28]) {
      expect(productCreateBodySchema.safeParse({ ...baseCreate, taxRate }).success).toBe(
        true
      );
    }
  });

  it("rejects taxRate -1 and 17 on create", () => {
    expect(productCreateBodySchema.safeParse({ ...baseCreate, taxRate: -1 }).success).toBe(
      false
    );
    expect(productCreateBodySchema.safeParse({ ...baseCreate, taxRate: 17 }).success).toBe(
      false
    );
  });

  it("rejects taxRate -1 and 17 on patch", () => {
    expect(productPatchBodySchema.safeParse({ taxRate: -1 }).success).toBe(false);
    expect(productPatchBodySchema.safeParse({ taxRate: 17 }).success).toBe(false);
  });

  it("rejects negative MRP, cost, offer, and last price on patch", () => {
    expect(productPatchBodySchema.safeParse({ mrp: -1 }).success).toBe(false);
    expect(productPatchBodySchema.safeParse({ basePrice: -0.01 }).success).toBe(false);
    expect(productPatchBodySchema.safeParse({ offerPrice: -5 }).success).toBe(false);
    expect(productPatchBodySchema.safeParse({ lastPrice: -1 }).success).toBe(false);
  });

  it("rejects negative cost and offer on create", () => {
    expect(
      productCreateBodySchema.safeParse({ ...baseCreate, basePrice: -1 }).success
    ).toBe(false);
    expect(
      productCreateBodySchema.safeParse({ ...baseCreate, offerPrice: -1 }).success
    ).toBe(false);
  });
});

describe("product MRP and offer persistence", () => {
  it("parse create/update bodies keep mrp and offer separate", () => {
    const create = productCreateBodySchema.parse({
      code: "X1",
      name: "Widget",
      basePrice: 800,
      offerPrice: 1200,
      mrp: 1500,
    });
    expect(productWriteMrpAndOffer(create)).toEqual({
      mrp: 1500,
      offerPrice: 1200,
    });

    const patch = productPatchBodySchema.parse({
      mrp: 1500,
      offerPrice: 1200,
    });
    expect(productMrpForStorage(patch.mrp)).toBe(1500);
    expect(patch.offerPrice).toBe(1200);
  });

  it("PATCH with MRP-only change preserves offer when lastPrice is unset (0)", () => {
    const parsed = productPatchBodySchema.parse({
      mrp: 1600,
      offerPrice: 1200,
      lastPrice: 0,
    });
    expect(productPatchPrismaData(parsed, new Date("2026-01-01T00:00:00Z"))).toEqual({
      mrp: 1600,
      offerPrice: 1200,
    });
  });

  it("PATCH with explicit offerPrice persists offer (never overwritten by lastPrice 0)", () => {
    const parsed = productPatchBodySchema.parse({
      offerPrice: 1200,
      lastPrice: 0,
    });
    expect(productPatchPrismaData(parsed)).toMatchObject({ offerPrice: 1200 });
    expect(productPatchPrismaData(parsed)).not.toHaveProperty("lastPricedAt");
  });

  it("PATCH persists description in prisma data", () => {
    const parsed = productPatchBodySchema.parse({
      description: "Long-form product notes",
    });
    expect(productPatchPrismaData(parsed)).toMatchObject({
      description: "Long-form product notes",
    });
  });

  it("PATCH with positive lastPrice syncs offer to last sold price", () => {
    const fixed = new Date("2026-06-01T12:00:00Z");
    const parsed = productPatchBodySchema.parse({ lastPrice: 1300 });
    expect(productPatchPrismaData(parsed, fixed)).toEqual({
      lastPrice: 1300,
      lastPricedAt: fixed,
      offerPrice: 1300,
    });
  });

  it("maps list columns to MRP vs offer without swapping", () => {
    expect(productListMrpValue(1500)).toBe(1500);
    expect(productListOfferValue(1200)).toBe(1200);
    expect(productListMrpValue(0)).toBeNull();
    expect(productListMrpValue(null)).toBeNull();
    expect(productListOfferValue(1200)).not.toBe(productListMrpValue(1500));
  });
});