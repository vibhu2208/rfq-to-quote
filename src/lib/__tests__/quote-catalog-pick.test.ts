import { describe, expect, it } from "vitest";
import {
  buildCatalogPickLinePatch,
  catalogPickUnit,
} from "@/lib/quote-catalog-pick";

describe("quote catalog pick", () => {
  it("populates cost from catalog base price and preserves pcs unit", () => {
    const patch = buildCatalogPickLinePatch(
      {
        id: "p1",
        code: "CAM-1",
        name: "Dome camera",
        unit: "pcs",
        description: "",
        offerPrice: 1100,
        basePrice: 750,
        taxRate: 18,
        mrp: 1500,
      },
      { aliasName: "", unit: "nos", description: "Client line" }
    );

    expect(patch.costPrice).toBe(750);
    expect(patch.unit).toBe("pcs");
    expect(catalogPickUnit("Pcs")).toBe("pcs");
    expect(patch.unitPrice).toBeGreaterThan(0);
  });

  it("never stores cost/basePrice as catalog MRP", () => {
    const patch = buildCatalogPickLinePatch(
      {
        id: "dome",
        code: "CCTV-CAM-DOME",
        name: "2MP Dome Camera",
        unit: "pcs",
        description: "",
        offerPrice: 1100,
        basePrice: 750,
        mrp: null,
        taxRate: 18,
      },
      {}
    );
    expect(patch.catalogMrp).toBeNull();
    expect(patch.costPrice).toBe(750);
  });

  it("does not map pcs to nos when the line still has the default unit", () => {
    const patch = buildCatalogPickLinePatch(
      {
        id: "p2",
        name: "Cable",
        unit: "PCS",
        offerPrice: 100,
        basePrice: 50,
        taxRate: 18,
      },
      { unit: "nos" }
    );
    expect(patch.unit).toBe("pcs");
  });
});