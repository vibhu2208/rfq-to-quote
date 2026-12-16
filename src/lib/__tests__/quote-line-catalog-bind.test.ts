import { describe, expect, it } from "vitest";
import {
  detachMismatchedQuoteCatalogBinding,
  hydrateQuoteEditorCatalogBinding,
} from "@/lib/quote-line-catalog-bind";

describe("detachMismatchedQuoteCatalogBinding", () => {
  it("clears MON-24-FHD when the quote line requires DisplayPort", () => {
    const productId = detachMismatchedQuoteCatalogBinding({
      aliasName: '24-inch Full HD IPS monitor (HDMI + DisplayPort)',
      productId: "mon-fhd",
      product: {
        name: "24 inch Full HD Monitor",
        description: "24 inch IPS FHD monitor, HDMI + VGA, 75Hz",
      },
    });
    expect(productId).toBeNull();
  });

  it("keeps a compatible catalog binding", () => {
    const productId = detachMismatchedQuoteCatalogBinding({
      aliasName: '24-inch Full HD IPS monitor (HDMI + DisplayPort)',
      productId: "mon-dp",
      product: {
        name: "24 inch FHD IPS Monitor HDMI DisplayPort",
        description: "24 inch IPS FHD monitor, HDMI + DisplayPort, 75Hz",
      },
    });
    expect(productId).toBe("mon-dp");
  });
});

describe("hydrateQuoteEditorCatalogBinding with RFQ selectionSource", () => {
  it("detaches only RFQ auto stale binds", () => {
    expect(
      hydrateQuoteEditorCatalogBinding({
        aliasName: '24-inch Full HD IPS monitor (HDMI + DisplayPort)',
        productId: "mon-fhd",
        rfqLineId: 3,
        rfqProductSelections: {
          lineSelection: { "3": "mon-fhd" },
          selectionSource: { "3": "auto" },
          lineVendorSelection: {},
          selectedIds: [],
          extras: [],
          addedLines: [],
        },
        product: {
          name: "24 inch Full HD Monitor",
          description: "24 inch IPS FHD monitor, HDMI + VGA, 75Hz",
        },
      })
    ).toBeNull();
  });
});