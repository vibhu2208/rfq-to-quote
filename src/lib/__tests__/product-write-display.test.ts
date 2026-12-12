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
  productWriteMrpAndOffer,
} from "@/lib/product-write-fields";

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