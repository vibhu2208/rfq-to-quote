import { describe, expect, it } from "vitest";
import {
  detachMismatchedQuoteCatalogBinding,
  hydrateQuoteEditorCatalogBinding,
  pdfStoredQuoteLineDescription,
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

describe("pdfStoredQuoteLineDescription", () => {
  const ALIAS = "24-inch Full HD IPS monitor (HDMI + DisplayPort)";
  const VGA_CATALOG_DESC = "24 inch IPS FHD monitor, HDMI + VGA, 75Hz";
  const monFhdProduct = {
    name: "24 inch Full HD Monitor",
    description: VGA_CATALOG_DESC,
  };

  it("does not fill an empty stored description from the catalog product on a bound line", () => {
    const dpProduct = {
      name: "24 inch FHD IPS Monitor HDMI DisplayPort",
      description: "24 inch IPS FHD monitor, HDMI + DisplayPort, 75Hz",
    };
    expect(
      pdfStoredQuoteLineDescription({
        lineDescription: "",
        hydrate: {
          aliasName: ALIAS,
          productId: "mon-dp",
          customItem: false,
          rfqLineId: null,
          rfqProductSelections: null,
          product: dpProduct,
        },
      })
    ).toBe("");
  });

  it("passes through a stored description that equals the alias unchanged", () => {
    expect(
      pdfStoredQuoteLineDescription({
        lineDescription: ALIAS,
        hydrate: {
          aliasName: ALIAS,
          productId: "mon-dp",
          customItem: false,
          rfqLineId: null,
          rfqProductSelections: null,
          product: {
            name: "24 inch FHD IPS Monitor HDMI DisplayPort",
            description: "24 inch IPS FHD monitor, HDMI + DisplayPort, 75Hz",
          },
        },
      })
    ).toBe(ALIAS);
  });

  it("KAN-10 / Q-2026-0100: omits VGA catalog copy when rfq context is absent on the row", () => {
    expect(
      pdfStoredQuoteLineDescription({
        lineDescription: VGA_CATALOG_DESC,
        hydrate: {
          aliasName: ALIAS,
          productId: "mon-fhd",
          customItem: false,
          rfqLineId: null,
          rfqProductSelections: null,
          product: monFhdProduct,
        },
      })
    ).toBe("");
  });
});