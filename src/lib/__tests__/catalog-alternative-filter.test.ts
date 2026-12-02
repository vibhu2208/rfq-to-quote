import { describe, expect, it } from "vitest";
import {
  alternativeNumericSpecConflicts,
  alternativeProductTypesConflict,
  alternativeSharesRfqProductType,
  extractAlternativeProductTypes,
  extractStatedChannelCount,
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

/** Simulates an exact/curated primary SKU score vs realistic alternative scores. */
const INFLATED_PRIMARY_SCORE = 920;

describe("catalog alternative quality filter", () => {
  it("drops LG TV alternative for 8CH HD DVR line", () => {
    const req = "8CH HD DVR";
    const tv = "147832 LG Smart Television Tv 75Inch 4K Ultra HD";
    expect(extractAlternativeProductTypes(req).has("dvr")).toBe(true);
    expect(shouldDropCatalogAlternative(req, tv, 30, INFLATED_PRIMARY_SCORE)).toBe(
      true
    );
    expect(alternativeProductTypesConflict(extractAlternativeProductTypes(req), tv)).toBe(
      true
    );
  });

  it("keeps 147660 DVR 8CHANNEL as alternative for 8CH HD DVR", () => {
    const req = "8CH HD DVR";
    const dvr = "147660 DVR 8CHANNEL";
    expect(extractStatedChannelCount(dvr)).toBe(8);
    expect(shouldDropCatalogAlternative(req, dvr, 55, INFLATED_PRIMARY_SCORE)).toBe(
      false
    );
    expect(alternativeNumericSpecConflicts(req, dvr)).toBe(false);
    expect(alternativeSharesRfqProductType(req, dvr)).toBe(true);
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

  it("keeps dome camera alternatives for 2MP Dome camera line (inflated primary score)", () => {
    const req = "2MP Dome camera";
    const keepNames = [
      "12179 CCTV IP DOME CAMERA",
      "151450 CP PLUS DOME CAMERA",
      "157154 CP PLUS 2MP Network IR Dome",
    ];
    for (const name of keepNames) {
      expect(
        shouldDropCatalogAlternative(req, name, 45, INFLATED_PRIMARY_SCORE),
        name
      ).toBe(false);
      expect(alternativeSharesRfqProductType(req, name)).toBe(true);
    }
  });

  it("keeps bullet camera alternatives for Bullet camera line (inflated primary score)", () => {
    const req = "Bullet camera";
    const keepNames = [
      "147618 BULLET CAMERA",
      "151715 CP PLUS IP BULLET CAMERA",
      "155105 CP PLUS 4MP IR Network Bullet",
    ];
    for (const name of keepNames) {
      expect(
        shouldDropCatalogAlternative(req, name, 48, INFLATED_PRIMARY_SCORE),
        name
      ).toBe(false);
      expect(alternativeSharesRfqProductType(req, name)).toBe(true);
    }
  });

  it("filterCatalogAlternatives preserves primary and removes type-conflicting alts only", () => {
    const req = "8CH HD DVR";
    const primary = altMatch("CCTV-DVR-8CH", INFLATED_PRIMARY_SCORE, "dvr-primary");
    const good = altMatch("147660 DVR 8CHANNEL", 52, "dvr-8ch");
    const tv = altMatch("147832 LG Smart Television Tv 75Inch 4K Ultra HD", 28, "lg-tv");
    const filtered = filterCatalogAlternatives(req, [primary, good, tv]);
    expect(filtered[0]?.product.id).toBe("dvr-primary");
    expect(filtered.map((m) => m.product.id).sort()).toEqual(["dvr-8ch", "dvr-primary"]);
  });

  it("integration: CCTV RFQ lines keep catalog alts when primary is exact SKU", () => {
    const lines: Array<{ req: string; primaryScore: number; alts: Array<{ name: string; score: number }> }> =
      [
        {
          req: "8CH HD DVR",
          primaryScore: 950,
          alts: [
            { name: "147660 DVR 8CHANNEL", score: 55 },
            { name: "147832 LG Smart Television Tv 75Inch 4K Ultra HD", score: 30 },
          ],
        },
        {
          req: "2MP Dome camera",
          primaryScore: 940,
          alts: [
            { name: "12179 CCTV IP DOME CAMERA", score: 40 },
            { name: "151450 CP PLUS DOME CAMERA", score: 45 },
            { name: "157154 CP PLUS 2MP Network IR Dome", score: 80 },
          ],
        },
        {
          req: "Bullet camera",
          primaryScore: 935,
          alts: [
            { name: "147618 BULLET CAMERA", score: 50 },
            { name: "151715 CP PLUS IP BULLET CAMERA", score: 48 },
            { name: "155105 CP PLUS 4MP IR Network Bullet", score: 42 },
          ],
        },
      ];

    for (const line of lines) {
      const primary = altMatch(`PRIMARY-${line.req}`, line.primaryScore, `pri-${line.req}`);
      const alts = line.alts.map((a, i) => altMatch(a.name, a.score, `alt-${i}`));
      const filtered = filterCatalogAlternatives(line.req, [primary, ...alts]);
      expect(filtered[0]?.score).toBe(line.primaryScore);
      const keptNames = new Set(filtered.slice(1).map((m) => m.product.name));
      const mustKeep = line.alts.filter((a) => !a.name.includes("Television")).map((a) => a.name);
      for (const name of mustKeep) {
        expect(keptNames.has(name), `${line.req}: ${name}`).toBe(true);
      }
      const mustDrop = line.alts.filter((a) => a.name.includes("Television")).map((a) => a.name);
      for (const name of mustDrop) {
        expect(keptNames.has(name), `${line.req}: ${name}`).toBe(false);
      }
    }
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
    expect(shouldDropCatalogAlternative(req, generic, 20, 80)).toBe(false);
  });
});