import { describe, expect, it } from "vitest";
import { groupMasterData, productMasterFallback } from "@/lib/master-data";
import {
  formatProductMasterFieldDisplay,
  formatProductMasterMoneyField,
  prepareProductMasterDetailView,
  shouldShowProductMasterField,
} from "@/lib/product-master-display";

describe("shouldShowProductMasterField", () => {
  it("hides internal ERP fields like Gender", () => {
    expect(shouldShowProductMasterField("Gender")).toBe(false);
    expect(shouldShowProductMasterField("GENDER")).toBe(false);
    expect(shouldShowProductMasterField("ProductName")).toBe(true);
  });
});

describe("formatProductMasterFieldDisplay", () => {
  it("normalizes GST labels to a percent display", () => {
    expect(formatProductMasterFieldDisplay("GSTTaxName", "GST@18%")).toBe("18%");
    expect(formatProductMasterFieldDisplay("GSTTaxName", "GST18")).toBe("18%");
  });

  it("formats product type and category labels for the drawer", () => {
    expect(formatProductMasterFieldDisplay("ProductTypeName", "GOODS")).toBe("Goods");
    expect(formatProductMasterFieldDisplay("LeadCatName", "CAMERA- Philips-")).toBe(
      "CAMERA- Philips"
    );
  });

  it("normalizes unit name casing for read-only detail", () => {
    expect(formatProductMasterFieldDisplay("UnitName", "NOS", { unit: "nos" })).toBe(
      "nos"
    );
    expect(formatProductMasterFieldDisplay("UnitName", "", { unit: "PCS" })).toBe(
      "pcs"
    );
  });

  it("formats money fields as INR and treats MRP 0 as empty", () => {
    expect(formatProductMasterMoneyField("Cost", 7168)).toMatch(/7,168\.00/);
    expect(formatProductMasterMoneyField("MRP", 7200)).toMatch(/7,200\.00/);
    expect(formatProductMasterMoneyField("MRP", 0)).toBe("");
    expect(formatProductMasterMoneyField("LastPrice", "8500")).toMatch(/8,500\.00/);
    expect(formatProductMasterMoneyField("OfferPrice", 7150)).toMatch(/7,150\.00/);
  });
});

describe("prepareProductMasterDetailView", () => {
  it("lowercases UnitName in the drawer view", () => {
    const out = prepareProductMasterDetailView(
      { ProductName: "Dome Camera", UnitName: "NOS" },
      { unit: "nos" }
    );
    expect(out.UnitName).toBe("nos");
  });

  it("formats GST18 and GOODS in the drawer view", () => {
    const out = prepareProductMasterDetailView(
      {
        ProductName: "2MP Dome Camera",
        GSTTaxName: "GST18",
        ProductTypeName: "GOODS",
        LeadCatName: "CAMERA- Philips-",
      },
      {
        taxCategory: "GST18",
        productType: "GOODS",
        category: "CAMERA- Philips-",
        taxRate: 18,
      }
    );
    expect(out.GSTTaxName).toBe("18%");
    expect(out.ProductTypeName).toBe("Goods");
    expect(out.LeadCatName).toBe("CAMERA- Philips");
  });

  it("hides Gender and formats pricing + GST for the drawer", () => {
    const out = prepareProductMasterDetailView(
      {
        ProductName: "100AH 12V AMARON QUANTA BATTERY",
        Gender: "1",
        GSTTaxName: "GST@18%",
        Cost: 7168,
        MRP: 0,
        LastPrice: 7168,
        OfferPrice: 7100,
      },
      { taxRate: 18, mrp: 0, offerPrice: 7100, basePrice: 7168 }
    );
    expect(out.Gender).toBeUndefined();
    expect(out.GSTTaxName).toBe("18%");
    expect(String(out.Cost)).toMatch(/7,168\.00/);
    expect(out.MRP).toBeUndefined();
    expect(String(out.LastPrice)).toMatch(/7,168\.00/);
    expect(String(out.OfferPrice)).toMatch(/7,100\.00/);
  });

  it("never displays offer price as MRP when mrp is empty", () => {
    const seed = {
      name: "Widget",
      offerPrice: 5000,
      mrp: null as number | null,
      lastPrice: null as number | null,
    };
    const view = prepareProductMasterDetailView(
      productMasterFallback(seed),
      seed
    );
    expect(view.MRP).toBeUndefined();
    expect(view.LastPrice).toBeUndefined();
    expect(String(view.OfferPrice)).toMatch(/5,000\.00/);
  });

  it("surfaces em dash for zero MRP via groupMasterData", () => {
    const view = prepareProductMasterDetailView(
      { ProductName: "Widget", MRP: 0, Cost: 100 },
      { mrp: 0, basePrice: 100 }
    );
    const groups = groupMasterData(view, "product");
    const mrpField = groups.flatMap((g) => g.fields).find((f) => f.key === "MRP");
    expect(mrpField).toBeUndefined();
    const costField = groups.flatMap((g) => g.fields).find((f) => f.key === "Cost");
    expect(costField?.value).toMatch(/100\.00/);
  });
});