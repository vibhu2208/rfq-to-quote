import { describe, expect, it } from "vitest";
import { groupMasterData, productMasterFallback } from "@/lib/master-data";
import {
  prepareProductMasterDetailView,
} from "@/lib/product-master-display";

describe("productMasterFallback", () => {
  it("does not substitute offer price for empty MRP or last price", () => {
    const raw = productMasterFallback({
      code: "P1",
      name: "Widget",
      offerPrice: 7150,
      mrp: null,
      lastPrice: null,
    });
    expect(raw.MRP).toBeNull();
    expect(raw.LastPrice).toBeNull();
    expect(raw.OfferPrice).toBeUndefined();
  });

  it("exposes catalog description for the details drawer", () => {
    const raw = productMasterFallback({
      code: "P1",
      name: "Widget",
      description: "Line note",
    });
    expect(raw.Description).toBe("Line note");
    expect(raw.Specs).toBe("Line note");
  });
});

describe("prepareProductMasterDetailView pricing + description", () => {
  it("shows offer price only and leaves MRP / last price empty", () => {
    const seed = {
      name: "Widget",
      offerPrice: 7150,
      mrp: null as number | null,
      lastPrice: null as number | null,
      description: "Saved text",
    };
    const view = prepareProductMasterDetailView(productMasterFallback(seed), seed);
    expect(view.MRP).toBeUndefined();
    expect(view.LastPrice).toBeUndefined();
    expect(String(view.OfferPrice)).toMatch(/7,150\.00/);
    expect(view.Description).toBe("Saved text");
  });

  it("surfaces empty Description with em dash when show empty is enabled", () => {
    const seed = {
      name: "Widget",
      description: "",
    };
    const view = prepareProductMasterDetailView(
      productMasterFallback(seed),
      seed
    );
    const groups = groupMasterData(view, "product", true);
    const descField = groups
      .flatMap((g) => g.fields)
      .find((f) => f.key === "Description");
    expect(descField?.label).toBe("Description");
    expect(descField?.value).toBe("—");
  });
});