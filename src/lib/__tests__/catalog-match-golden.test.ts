import { describe, expect, it } from "vitest";
import type { Product } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import {
  buildCatalogMatchContext,
  matchProductsToRfqItems,
  retrieveCatalogCandidates,
  retrieveCatalogCandidatesFullScan,
} from "@/lib/product-match";
import { sortMatchesByScore } from "@/lib/rfq-workspace";

function fakeProduct(
  partial: Partial<Product> & Pick<Product, "id" | "code" | "name">
): Product {
  return {
    description: "",
    unit: "pcs",
    uqc: "NOS",
    hsnCode: null,
    productType: "GOODS",
    sourceProductId: partial.code,
    modelNo: null,
    partNo: null,
    commCode: null,
    category: null,
    subCategory: null,
    brand: null,
    batchNo: null,
    popularCode: null,
    photoPath: null,
    gstTaxName: null,
    mrp: null,
    lastPrice: null,
    lastPricedAt: null,
    openingStock: new Decimal(0),
    isStockable: true,
    sourceGender: null,
    masterData: {},
    basePrice: new Decimal(100),
    offerPrice: new Decimal(100),
    taxRate: new Decimal(18),
    taxCategory: "GST18",
    active: true,
    organisationId: "org1",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...partial,
  };
}

/** Production-shaped names from live RFQ regressions (skipAi path). */
const goldenCatalog: Product[] = [
  // CAT6 cables (expected for "CAT6 Wire")
  fakeProduct({
    id: "151276",
    code: "151276",
    name: "CAT6 CABLE",
    category: "CABLE",
    description: "Cat6 UTP cable",
  }),
  fakeProduct({
    id: "151446",
    code: "151446",
    name: "CAT6 CABLE 100MTR",
    category: "CABLE",
    description: "Cat6 cable roll 100 meter",
  }),
  fakeProduct({
    id: "147463",
    code: "147463",
    name: "CABLE CAT6 305MTR BOX",
    category: "CABLE",
    description: "Cat6 cable 305m box",
  }),
  fakeProduct({
    id: "155141",
    code: "155141",
    name: "CAT6 NORDEN/CABLE/ CAT6 UTP 4 PAIR CABLE FRPVC GY",
    category: "CABLE",
    description: "Cat6 UTP 4 pair",
  }),
  fakeProduct({
    id: "151912",
    code: "151912",
    name: "Cable Manager COMMSCOPE",
    category: "CABLE",
    brand: "Commscope",
    description: "Horizontal cable manager for rack",
  }),
  fakeProduct({
    id: "147521",
    code: "147521",
    name: "CABLE CAT6 150MTR BOX",
    category: "CABLE",
    description: "Cat6 bulk cable 150m box",
    openingStock: new Decimal(50),
  }),
  // Racks
  fakeProduct({
    id: "147547",
    code: "147547",
    name: "RACK 6U",
    category: "NETWORKING",
    description: "6U wall mount rack",
  }),
  fakeProduct({
    id: "151097",
    code: "151097",
    name: "RACK 9U",
    category: "NETWORKING",
    description: "9U network rack",
  }),
  fakeProduct({
    id: "151524",
    code: "151524",
    name: "RACK 9U - HSN 853810",
    category: "NETWORKING",
    description: "9U rack cabinet",
  }),
  fakeProduct({
    id: "151120",
    code: "151120",
    name: "RACK 12U",
    category: "NETWORKING",
    description: "12U rack",
  }),
  fakeProduct({
    id: "147546",
    code: "147546",
    name: "Rack 4U",
    category: "NETWORKING",
    description: "4U rack",
  }),
  fakeProduct({
    id: "148933",
    code: "148933",
    name: "42U Rack Enclosures Networking/Server Rack (Q3)",
    category: "NETWORKING",
    description: "42U server rack",
  }),
  // Distractors (face plate, tools, patch panel, etc.)
  fakeProduct({
    id: "147656",
    code: "147656",
    name: "D-LINK FACE PLATE",
    category: "CABLE",
    brand: "D-Link",
    description: "Keystone face plate",
  }),
  fakeProduct({
    id: "crimp",
    code: "152001",
    name: "RJ45 CRIMPING TOOL",
    category: "CABLE",
    description: "Crimping tool for RJ45",
  }),
  fakeProduct({
    id: "ap",
    code: "152002",
    name: "D-LINK ACCESS POINT",
    category: "NETWORKING",
    brand: "D-Link",
    description: "Wireless access point",
  }),
  fakeProduct({
    id: "147529",
    code: "147529",
    name: "CAT6 PATCH PANEL - 24PORT D-LINK",
    category: "CABLE",
    brand: "D-Link",
    description: "Patch panel",
    openingStock: new Decimal(10),
  }),
  // Monitors
  fakeProduct({
    id: "155139",
    code: "155139",
    name: "DELL 22 E2225HSM",
    category: "TFT",
    brand: "Dell",
    description: 'Dell 22" monitor',
  }),
  fakeProduct({
    id: "147677",
    code: "147677",
    name: "DELL 24 INCH MONITOR",
    category: "TFT",
    brand: "Dell",
    description: "Dell 24 inch LCD monitor",
  }),
  fakeProduct({
    id: "148934",
    code: "148934",
    name: "LG 24INCH LCD MONITOR",
    category: "TFT",
    brand: "LG",
    description: "LG 24 inch LCD",
  }),
  fakeProduct({
    id: "151930",
    code: "151930",
    name: "GEONIX 24Inch Led Monitor",
    category: "TFT",
    description: "24 inch LED monitor",
  }),
  fakeProduct({
    id: "mon24fhd",
    code: "MON-24-FHD",
    name: "24 inch Full HD Monitor",
    category: "TFT",
    description: "24 inch FHD IPS HDMI",
  }),
  // PVC / RJ45
  fakeProduct({
    id: "151425",
    code: "151425",
    name: "PVC BOX",
    category: "CABLE",
    description: "PVC wall box",
    openingStock: new Decimal(0),
  }),
  fakeProduct({
    id: "147495",
    code: "147495",
    name: "RJ45 Connector",
    category: "CABLE",
    description: "RJ45 modular connector",
    openingStock: new Decimal(5),
  }),
  fakeProduct({
    id: "155077",
    code: "155077",
    name: "RJ45 CONNECTOR",
    category: "CABLE",
    description: "RJ45 modular connector",
    openingStock: new Decimal(0),
  }),
  fakeProduct({
    id: "155077dlink",
    code: "155078",
    name: "D-LINK RJ45 CONNECTOR",
    category: "CABLE",
    brand: "D-Link",
    description: "RJ45 modular connector",
    openingStock: new Decimal(0),
  }),
  // Patch cord vs bulk
  fakeProduct({
    id: "patch2m",
    code: "151277",
    name: "CAT6 PATCH CORD 2 MTR",
    category: "CABLE",
    description: "Cat6 patch cord 2 meter",
  }),
  fakeProduct({
    id: "bulk305",
    code: "147712",
    name: "CAT6 LAN CABLE 305M",
    category: "CABLE",
    description: "Cat6 bulk cable 305 meter roll",
  }),
  // Mice
  fakeProduct({
    id: "wm1",
    code: "151806",
    name: "HP WIRELESS MOUSE",
    category: "Misc",
    brand: "HP",
    description: "Wireless mouse",
    openingStock: new Decimal(5),
  }),
  fakeProduct({
    id: "wm2",
    code: "147500",
    name: "LOGITECH WIRED MOUSE",
    category: "Misc",
    brand: "Logitech",
    description: "USB wired mouse",
    openingStock: new Decimal(20),
  }),
  // Extra distractors
  fakeProduct({
    id: "io-box",
    code: "151093",
    name: "Cat 6 I/O BOX",
    category: "CABLE",
    description: "Cat6 I/O box",
  }),
  fakeProduct({
    id: "rack-pdu",
    code: "152100",
    name: "RACK PDU 8 OUTLET",
    category: "NETWORKING",
    description: "Rack mount PDU",
  }),
  fakeProduct({
    id: "rack-srv",
    code: "152101",
    name: "RACK SERVER 1U",
    category: "SERVER",
    description: "1U rack server",
  }),
  fakeProduct({
    id: "mgr2",
    code: "152102",
    name: "VERTICAL CABLE MANAGER",
    category: "NETWORKING",
    description: "Vertical cable manager",
  }),
];

type GoldenCase = {
  description: string;
  assertTop: (code: string, name: string) => void;
  rejectCodes?: string[];
};

const goldenCases: GoldenCase[] = [
  {
    description: "CAT6 Wire",
    assertTop: (code) => {
      expect(["151276", "151446", "147463", "155141", "147712", "147521"]).toContain(code);
      expect(code).not.toBe("151912");
    },
    rejectCodes: ["151912", "151093"],
  },
  {
    description: "Rack",
    assertTop: (code, name) => {
      expect(name.toUpperCase()).toMatch(/\bRACK\b/);
      expect(code).toMatch(/147547|151097|151524|151120|147546|148933/);
    },
    rejectCodes: ["147656", "152001", "152002"],
  },
  {
    description: "Rack 9U",
    assertTop: (code) => {
      expect(["151097", "151524"]).toContain(code);
    },
    rejectCodes: ["151120", "147547"],
  },
  {
    description: "24 inch FHD IPS monitor",
    assertTop: (code) => {
      expect(["147677", "148934", "151930", "MON-24-FHD"]).toContain(code);
      expect(code).not.toBe("155139");
    },
    rejectCodes: ["155139"],
  },
  {
    description: "PVC BOX",
    assertTop: (code) => expect(code).toBe("151425"),
    rejectCodes: ["147521"],
  },
  {
    description: "RJ-45 Connector",
    assertTop: (code) => expect(code).toBe("147495"),
    rejectCodes: ["147529", "155078"],
  },
  {
    description: "Cat6 patch cord 2 m",
    assertTop: (code) => expect(code).toBe("151277"),
    rejectCodes: ["147712", "151446"],
  },
  {
    description: "wireless mouse",
    assertTop: (code) => {
      expect(code).toBe("151806");
    },
    rejectCodes: ["147500"],
  },
];

function matchLine(description: string) {
  const rows = matchProductsToRfqItems(goldenCatalog, {
    parsedSpecs: {
      items: [{ description, quantity: 1, unit: "pcs" }],
    },
  });
  return rows[0]?.matches[0];
}

describe("catalog match golden (inverted-index path)", () => {
  for (const row of goldenCases) {
    it(`top-1: ${row.description}`, () => {
      const top = matchLine(row.description);
      expect(top, `no match for ${row.description}`).toBeTruthy();
      row.assertTop(top!.product.code, top!.product.name);
      if (row.rejectCodes?.length) {
        const codes = matchProductsToRfqItems(goldenCatalog, {
          parsedSpecs: { items: [{ description: row.description, quantity: 1, unit: "pcs" }] },
        })[0]?.matches.map((m) => m.product.code);
        for (const bad of row.rejectCodes) {
          expect(codes?.[0]).not.toBe(bad);
        }
      }
    });
  }

  it("top-1: 24INCH FHD IPS monitor (glued size token)", () => {
    const top = matchLine("24INCH FHD IPS monitor");
    expect(["147677", "148934", "151930", "MON-24-FHD"]).toContain(top?.product.code);
    expect(top?.product.code).not.toBe("155139");
  });

  it("stock does not reorder PVC BOX below relevance", () => {
    const items = matchProductsToRfqItems(goldenCatalog, {
      parsedSpecs: { items: [{ description: "PVC BOX", quantity: 1, unit: "pcs" }] },
    });
    const matches = items[0]?.matches || [];
    const ordered = sortMatchesByScore(matches, (id) =>
      id === "151425" ? 0 : id === "147521" ? 50 : 5
    );
    expect(ordered[0]?.product.code).toBe("151425");
  });

  it("warm 3-line retrieval stays under 300ms", () => {
    const ctx = buildCatalogMatchContext(goldenCatalog);
    const lines = ["CAT6 Wire", "Rack 9U", "24 inch FHD IPS monitor"];
    for (const text of lines) {
      matchProductsToRfqItems(goldenCatalog, {
        parsedSpecs: { items: [{ description: text, quantity: 1, unit: "pcs" }] },
      });
    }
    const t0 = performance.now();
    for (const text of lines) {
      const rows = matchProductsToRfqItems(goldenCatalog, {
        parsedSpecs: { items: [{ description: text, quantity: 1, unit: "pcs" }] },
      }, 20, ctx);
      expect(rows[0]?.matches[0]).toBeTruthy();
    }
    expect(performance.now() - t0).toBeLessThan(300);
  });

  it("inverted-index top-5 matches full-scan top-5 for golden lines", () => {
    const ctx = buildCatalogMatchContext(goldenCatalog);
    for (const row of goldenCases) {
      const items = matchProductsToRfqItems(goldenCatalog, {
        parsedSpecs: { items: [{ description: row.description, quantity: 1, unit: "pcs" }] },
      });
      const keywords = items[0]?.keywords || [];
      const input = { keywords, constraintText: row.description };
      const pre = retrieveCatalogCandidates(ctx, input, 5).map((m) => m.product.id);
      const full = retrieveCatalogCandidatesFullScan(ctx, input, 5).map((m) => m.product.id);
      expect(pre, row.description).toEqual(full);
    }
  });
});