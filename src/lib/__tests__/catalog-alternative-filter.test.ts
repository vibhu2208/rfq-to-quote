import { describe, expect, it } from "vitest";
import {
  alternativeNumericSpecConflicts,
  alternativeProductTypesConflict,
  extractAlternativeProductTypes,
  filterCatalogAlternatives,
  shouldDropCatalogAlternative,
} from "@/lib/catalog-alternative-filter";
import type { ProductMatch } from "@/lib/product-match";

function altMatch(
  name: string,
  score: number,
  id = name.toLowerCase().replace(/\s+/g, "-")
): ProductMatch {
  return {
    score,
    matchedTokens: [],
    product: {
      id,
      code: id,
      name,
      description: "",
      unit: "pcs",
      offerPrice: 100,
      lastPrice: null,
      taxRate: 18,
    },
  };
}

describe("catalog alternative quality filter", () => {
  it("drops LG TV alternative for 8CH HD DVR line", () => {
    const req = "8CH HD DVR";
    const tv = "147832 LG Smart Television Tv 75Inch 4K Ultra HD";
    expect(extractAlternativeProductTypes(req).has("dvr")).toBe(true);
    expect(
      shouldDropCatalogAlternative(req, tv, 30, 80)
    ).toBe(true);
    expect(alternativeProductTypesConflict(extractAlternativeProductTypes(req), tv)).toBe(
      true
    );
  });

  it("keeps 147660 DVR 8CHANNEL as alternative for 8CH HD DVR", () => {
    const req = "8CH HD DVR";
    const dvr = "147660 DVR 8CHANNEL";
    expect(shouldDropCatalogAlternative(req, dvr, 55, 80)).toBe(false);
    expect(alternativeNumericSpecConflicts(req, dvr)).toBe(false);
  });

  it("drops enterprise SAS HDD for plain 4TB HDD RFQ", () => {
    const req = "4TB HDD";
    const sas = "151547 LNPR5441 4TB 7.2K SAS 12Gbps";
    expect(shouldDropCatalogAlternative(req, sas, 40, 70)).toBe(true);
    expect(alternativeNumericSpecConflicts(req, sas)).toBe(true);
  });

  it("drops 6-port POE 4+2 switch for 16 Port PoE Switch RFQ", () => {
    const req = "16 Port PoE Switch";
    const small = "151255 POE 4+2 SWITCH";
    expect(alternativeNumericSpecConflicts(req, small)).toBe(true);
    expect(shouldDropCatalogAlternative(req, small, 35, 75)).toBe(true);
  });

  it("keeps CP PLUS 2MP Dome as alternative for dome RFQ line", () => {
    const req = "CP PLUS 2MP Dome";
    const dome = "CP PLUS 2MP DOME CAMERA";
    expect(extractAlternativeProductTypes(req).has("camera")).toBe(true);
    expect(shouldDropCatalogAlternative(req, dome, 50, 80)).toBe(false);
  });

  it("filterCatalogAlternatives preserves primary and removes weak alts", () => {
    const req = "8CH HD DVR";
    const primary = altMatch("147660 DVR 8CHANNEL", 82, "dvr-primary");
    const tv = altMatch("147832 LG Smart Television Tv 75Inch 4K Ultra HD", 28, "lg-tv");
    const dvr2 = altMatch("DVR 8CH HIKVISION", 60, "dvr-alt");
    const filtered = filterCatalogAlternatives(req, [primary, tv, dvr2]);
    expect(filtered[0]?.product.id).toBe("dvr-primary");
    expect(filtered.some((m) => m.product.id === "lg-tv")).toBe(false);
    expect(filtered.some((m) => m.product.id === "dvr-alt")).toBe(true);
  });

  it("does not filter when RFQ line has no recognizable product type", () => {
    const req = "office supplies as per annexure";
    expect(extractAlternativeProductTypes(req).size).toBe(0);
    expect(
      shouldDropCatalogAlternative(req, "Random widget 12v", 10, 50)
    ).toBe(false);
  });

  it("keeps alternatives without stated port/channel counts", () => {
    const req = "16 Port PoE Switch";
    const generic = "NETGEAR MANAGED SWITCH GIGABIT";
    expect(alternativeNumericSpecConflicts(req, generic)).toBe(false);
  });
});