import { describe, expect, it } from "vitest";
import {
  productListMrpValue,
  productListOfferValue,
} from "@/lib/product-list-display";
import {
  productCreateBodySchema,
  productMrpForStorage,
  productPatchBodySchema,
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

  it("maps list columns to MRP vs offer without swapping", () => {
    expect(productListMrpValue(1500)).toBe(1500);
    expect(productListOfferValue(1200)).toBe(1200);
    expect(productListMrpValue(0)).toBeNull();
    expect(productListMrpValue(null)).toBeNull();
    expect(productListOfferValue(1200)).not.toBe(productListMrpValue(1500));
  });
});