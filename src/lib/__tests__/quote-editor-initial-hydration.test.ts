import { describe, expect, it } from "vitest";
import { quoteLineDetails } from "@/lib/quote-format";
import {
  hydrateQuoteEditorLineCatalogFromStored,
  hydrateQuoteEditorLineDescriptionFromStored,
} from "@/lib/quote-editor-initial-hydration";

const MON_FHD = {
  name: "24 inch Full HD Monitor",
  description: "24 inch IPS FHD monitor, HDMI + VGA, 75Hz",
};

const REQUIREMENT =
  '24-inch Full HD IPS monitor (HDMI + DisplayPort)';

describe("quote editor initial hydration (quotes/[id]/page path)", () => {
  it("KAN-10: detaches RFQ auto MON-24-FHD on first open without clearing client alias", () => {
    const hydrated = hydrateQuoteEditorLineCatalogFromStored({
      aliasName: REQUIREMENT,
      productId: "mon-fhd",
      customItem: false,
      rfqLineId: 3,
      rfqProductSelections: {
        lineSelection: { "3": "mon-fhd" },
        selectionSource: { "3": "auto" },
        lineVendorSelection: {},
        selectedIds: ["mon-fhd"],
        extras: [],
        addedLines: [],
      },
      product: MON_FHD,
      catalogName: MON_FHD.name,
      catalogCode: "MON-24-FHD",
      catalogSourceId: null,
    });
    expect(hydrated.productId).toBeNull();
    expect(hydrated.catalogName).toBe("");
    expect(hydrated.catalogCode).toBe("");
  });

  it("keeps RFQ manual catalog pick even when specs look mismatched", () => {
    const hydrated = hydrateQuoteEditorLineCatalogFromStored({
      aliasName: REQUIREMENT,
      productId: "mon-fhd",
      customItem: false,
      rfqLineId: 3,
      rfqProductSelections: {
        lineSelection: { "3": "mon-fhd" },
        selectionSource: { "3": "manual" },
        lineVendorSelection: {},
        selectedIds: ["mon-fhd"],
        extras: [],
        addedLines: [],
      },
      product: MON_FHD,
      catalogName: MON_FHD.name,
      catalogCode: "MON-24-FHD",
      catalogSourceId: null,
    });
    expect(hydrated.productId).toBe("mon-fhd");
    expect(hydrated.catalogCode).toBe("MON-24-FHD");
  });

  it("keeps quote-only catalog override when quote productId differs from RFQ auto pick", () => {
    const hydrated = hydrateQuoteEditorLineCatalogFromStored({
      aliasName: REQUIREMENT,
      productId: "user-picked-dp",
      customItem: false,
      rfqLineId: 3,
      rfqProductSelections: {
        lineSelection: { "3": "mon-fhd" },
        selectionSource: { "3": "auto" },
        lineVendorSelection: {},
        selectedIds: ["mon-fhd"],
        extras: [],
        addedLines: [],
      },
      product: {
        name: "24 inch FHD IPS Monitor HDMI DisplayPort",
        description: "24 inch IPS FHD monitor, HDMI + DisplayPort, 75Hz",
      },
      catalogName: "24 inch FHD IPS Monitor HDMI DisplayPort",
      catalogCode: "MON-24-DP",
      catalogSourceId: null,
    });
    expect(hydrated.productId).toBe("user-picked-dp");
  });
});

const RFQ_AUTO_SELECTIONS = {
  lineSelection: { "3": "mon-fhd" },
  selectionSource: { "3": "auto" },
  lineVendorSelection: {},
  selectedIds: ["mon-fhd"],
  extras: [],
  addedLines: [],
};

const STORED_CATALOG_DESC = "24 inch IPS FHD monitor, HDMI + VGA, 75Hz";

describe("quote editor line description hydrate (display-only)", () => {
  it("KAN-10: omits mismatched catalog description when auto binding is detached", () => {
    const description = hydrateQuoteEditorLineDescriptionFromStored({
      aliasName: REQUIREMENT,
      lineDescription: STORED_CATALOG_DESC,
      productId: "mon-fhd",
      customItem: false,
      rfqLineId: 3,
      rfqProductSelections: RFQ_AUTO_SELECTIONS,
      product: MON_FHD,
    });
    expect(description).toBe("");
    expect(quoteLineDetails(REQUIREMENT, description)).toBe("");
  });

  it("keeps a custom description that differs from the catalog product text", () => {
    const custom = "Client note: must include DisplayPort, not VGA.";
    const description = hydrateQuoteEditorLineDescriptionFromStored({
      aliasName: REQUIREMENT,
      lineDescription: custom,
      productId: "mon-fhd",
      customItem: false,
      rfqLineId: 3,
      rfqProductSelections: RFQ_AUTO_SELECTIONS,
      product: MON_FHD,
    });
    expect(description).toBe(custom);
  });

  it("keeps catalog description when RFQ manual binding is compatible", () => {
    const description = hydrateQuoteEditorLineDescriptionFromStored({
      aliasName: REQUIREMENT,
      lineDescription: STORED_CATALOG_DESC,
      productId: "mon-fhd",
      customItem: false,
      rfqLineId: 3,
      rfqProductSelections: {
        ...RFQ_AUTO_SELECTIONS,
        selectionSource: { "3": "manual" },
      },
      product: MON_FHD,
    });
    expect(description).toBe(STORED_CATALOG_DESC);
  });
});