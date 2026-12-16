import { describe, expect, it } from "vitest";
import type { Product } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import {
  applyRerankOrder,
  buildCatalogMatchContext,
  catalogBindingLooksMismatched,
  extractMatchConstraints,
  matchProductsToRfqItems,
  retrieveCatalogCandidates,
  retrieveCatalogCandidatesFullScan,
  shouldAutoBindCatalogMatch,
} from "@/lib/product-match";
import { sortMatchesForWorkspace } from "@/lib/rfq-workspace";

function fakeProduct(
  partial: Partial<Product> & Pick<Product, "id" | "code" | "name">
): Product {
  return {
    description: "",
    unit: "pcs",
    uqc: "NOS",
    hsnCode: null,
    productType: "GOODS",
    sourceProductId: null,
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

const catalog = [
  fakeProduct({
    id: "disp50",
    code: "148968",
    name: "50 inch Samsung Display",
    category: "LED Display Samsung",
    description: "50 inch Samsung LED display panel",
  }),
  fakeProduct({
    id: "cord1",
    code: "151900",
    name: "CAT6 PATCH CORD 1 MTR COMMSCOPE",
    category: "CABLE",
    description: "Cat6 patch cord 1 meter",
  }),
  fakeProduct({
    id: "panel24",
    code: "147529",
    name: "CAT6 PATCH PENAL - 24PORT D-LINK",
    category: "CABLE",
    brand: "D-Link",
    description: "Cat6 patch panel 24 port D-Link",
  }),
  fakeProduct({
    id: "cord-dl",
    code: "147690",
    name: "D-LINK PATCH CORD 1MTR",
    category: "CABLE",
    brand: "D-Link",
    description: "D-Link Cat6 patch cord 1m",
  }),
  fakeProduct({
    id: "ups1",
    code: "UPS-1KVA",
    name: "UPS 1KVA Online",
    category: "UPS",
    description: "1 kVA online UPS",
  }),
  fakeProduct({
    id: "ups2",
    code: "151044",
    name: "APC 2KVA UPS",
    category: "UPS",
    brand: "APC",
    description: "APC 2 kVA UPS",
  }),
  fakeProduct({
    id: "sw16",
    code: "151041",
    name: "16 PORT SWITCH",
    category: "NETWORKING",
    description: "16 port gigabit switch",
  }),
  fakeProduct({
    id: "sw16poe",
    code: "151936",
    name: "CP PLUS POE SWITCH 16 PORT",
    category: "NETWORKING",
    description: "CP Plus PoE switch 16 port",
  }),
  fakeProduct({
    id: "mon24",
    code: "MON-24-DP",
    name: "24 inch FHD IPS Monitor HDMI DisplayPort",
    category: "TFT",
    description: "24 inch IPS FHD monitor, HDMI + DisplayPort, 75Hz",
  }),
  fakeProduct({
    id: "mon32",
    code: "MON-32-4K",
    name: "32 inch 4K Monitor",
    category: "TFT",
    description: "32 inch 4K UHD monitor, HDMI/DP",
  }),
  fakeProduct({
    id: "sw24",
    code: "SW-24-DL",
    name: "24 PORT D-LINK SWITCH",
    category: "NETWORKING",
    brand: "D-Link",
    description: "24 port gigabit switch D-Link",
  }),
  fakeProduct({
    id: "ram8",
    code: "RAM-DDR4-8",
    name: "8GB DDR4 Desktop RAM",
    category: "RAM",
    description: "8 GB DDR4 desktop memory",
  }),
  fakeProduct({
    id: "ram16",
    code: "RAM-DDR4-16",
    name: "16GB DDR4 Desktop RAM",
    category: "RAM",
    description: "16 GB DDR4 desktop memory stick",
  }),
  fakeProduct({
    id: "mon24vga",
    code: "MON-24-VGA",
    name: "24 inch FHD Monitor HDMI VGA",
    category: "TFT",
    description: "24 inch FHD monitor, HDMI + VGA",
  }),
  fakeProduct({
    id: "mon22",
    code: "MON-22-FHD",
    name: "22 inch FHD Monitor",
    category: "TFT",
    description: "22 inch FHD LED monitor",
  }),
  fakeProduct({
    id: "mon27",
    code: "MON-27-QHD",
    name: "27 inch QHD Monitor",
    category: "TFT",
    description: "27 inch QHD IPS monitor",
  }),
  fakeProduct({
    id: "mon24uhd",
    code: "MON-24-4K",
    name: "24 inch 4K Monitor",
    category: "TFT",
    description: "24 inch UHD 4K monitor",
  }),
];

describe("extractMatchConstraints", () => {
  it("reads screen size, cable length, kVA, port count, and RAM", () => {
    expect(extractMatchConstraints("24-inch FHD monitor").screenInches).toBe(24);
    expect(
      extractMatchConstraints("LED DELL E2225HSM 22 VA FHD IPS").screenInches
    ).toBe(22);
    expect(extractMatchConstraints("LED DELL 20TN HD+").screenInches).toBe(20);
    expect(extractMatchConstraints("1000 VA UPS").capacityKva).toBe(1);
    expect(extractMatchConstraints("1000 VA UPS").screenInches).toBeNull();
    expect(extractMatchConstraints('24" Full HD IPS display').screenInches).toBe(
      24
    );
    expect(extractMatchConstraints("Cat6 patch cord 1 m").cableMeters).toBe(1);
    expect(extractMatchConstraints("1 kVA UPS").capacityKva).toBe(1);
    expect(extractMatchConstraints("16-port switch").portCount).toBe(16);
    expect(extractMatchConstraints("Sixteen-port network switch").portCount).toBe(
      16
    );
    expect(extractMatchConstraints("24-port patch panel").typeFamily).toBe(
      "patch_panel"
    );
    expect(extractMatchConstraints("Short CAT-6 jumper leads").typeFamily).toBe(
      "patch_cord"
    );
    expect(
      extractMatchConstraints("16 GB DDR4 desktop memory stick").capacityGb
    ).toBe(16);
  });
});

describe("catalog auto-match constraints", () => {
  it("does not prefer a 50-inch display for CAT6 1m patch cords", () => {
    const matches = matchProductsToRfqItems(catalog, {
      parsedSpecs: {
        items: [
          {
            description: "50 CAT6 1 m patch cords",
            quantity: 50,
            unit: "pcs",
            category: "CABLE",
          },
        ],
      },
    });
    expect(matches[0]?.matches[0]?.product.code).toBe("151900");
    expect(
      matches[0]?.matches.every((m) => m.product.code !== "148968")
    ).toBe(true);
  });

  it("prefers D-Link patch panel over patch cord", () => {
    const matches = matchProductsToRfqItems(catalog, {
      parsedSpecs: {
        items: [
          {
            description: "24-port D-Link patch panel",
            quantity: 1,
            unit: "pcs",
            brand: "D-Link",
            category: "CABLE",
          },
        ],
      },
    });
    expect(matches[0]?.matches[0]?.product.code).toBe("147529");
  });

  it("prefers 1kVA UPS over 2kVA", () => {
    const matches = matchProductsToRfqItems(catalog, {
      parsedSpecs: {
        items: [
          {
            description: "1 kVA UPS",
            quantity: 1,
            unit: "pcs",
            category: "UPS",
          },
        ],
      },
    });
    expect(matches[0]?.matches[0]?.product.code).toBe("UPS-1KVA");
  });

  it("prefers non-PoE 16-port switch when RFQ does not ask for PoE", () => {
    const matches = matchProductsToRfqItems(catalog, {
      parsedSpecs: {
        items: [
          {
            description: "16-port switch",
            quantity: 1,
            unit: "pcs",
            category: "NETWORKING",
          },
        ],
      },
    });
    expect(matches[0]?.matches[0]?.product.code).toBe("151041");
  });

  it("rejects 32-inch monitor for a 24-inch DisplayPort RFQ", () => {
    const matches = matchProductsToRfqItems(catalog, {
      parsedSpecs: {
        items: [
          {
            description: "24-inch FHD IPS monitor HDMI+DisplayPort",
            quantity: 15,
            unit: "pcs",
            category: "TFT",
          },
        ],
      },
    });
    expect(matches[0]?.matches[0]?.product.code).toBe("MON-24-DP");
    expect(
      matches[0]?.matches.every((m) => m.product.code !== "MON-32-4K")
    ).toBe(true);
  });

  it("flags mismatched bindings and blocks weak auto-bind", () => {
    expect(
      catalogBindingLooksMismatched(
        "50 CAT6 1 m patch cords",
        "50 inch Samsung Display"
      )
    ).toBe(true);

    const wrong = {
      score: 40,
      product: {
        id: "x",
        code: "148968",
        name: "50 inch Samsung Display",
        description: "50 inch panel",
        unit: "pcs",
        offerPrice: 1,
        lastPrice: null,
        taxRate: 28,
      },
    };
    expect(shouldAutoBindCatalogMatch(wrong, "50 CAT6 1 m patch cords")).toBe(
      false
    );
  });

  it("KAN-15: real Pune RFQ lines do not bind on quantity/size collisions", () => {
    const lines = [
      {
        description: "Sixteen-port network switch for the office floor",
        quantity: 3,
        unit: "pcs",
        category: "NETWORKING",
        expectCode: "151041",
        // PoE 16-port may still appear as an alt; 24-port must never.
        rejectCodes: ["SW-24-DL"],
      },
      {
        description: "Short CAT-6 jumper leads",
        quantity: 50,
        unit: "pcs",
        category: "CABLE",
        expectCode: "151900",
        rejectCodes: ["148968"],
      },
      {
        description: "24-port Cat6 patch panel",
        quantity: 2,
        unit: "pcs",
        brand: "D-Link",
        category: "NETWORKING",
        expectCode: "147529",
        rejectCodes: ["SW-24-DL", "147690"],
      },
      {
        description: '24" Full HD IPS display, must have a DisplayPort input',
        quantity: 10,
        unit: "pcs",
        category: "TFT",
        expectCode: "MON-24-DP",
        rejectCodes: ["MON-32-4K"],
      },
      {
        description: "16 GB DDR4 desktop memory stick",
        quantity: 12,
        unit: "pcs",
        category: "RAM",
        expectCode: "RAM-DDR4-16",
        rejectCodes: ["RAM-DDR4-8"],
      },
    ] as const;

    for (const line of lines) {
      const matches = matchProductsToRfqItems(catalog, {
        parsedSpecs: {
          items: [
            {
              description: line.description,
              quantity: line.quantity,
              unit: line.unit,
              brand: "brand" in line ? line.brand : null,
              category: line.category,
            },
          ],
        },
      });
      expect(matches[0]?.matches[0]?.product.code, line.description).toBe(
        line.expectCode
      );
      for (const code of line.rejectCodes) {
        expect(
          matches[0]?.matches.every((m) => m.product.code !== code),
          `${line.description} should not suggest ${code}`
        ).toBe(true);
      }
    expect(
      shouldAutoBindCatalogMatch(matches[0]?.matches[0], line.description)
    ).toBe(true);
    }
  });

  it("KAN-223: ranks real 24-inch catalog SKUs above 20/22-inch VA and TN names", () => {
    const ticketCatalog = [
      ...catalog,
      fakeProduct({
        id: "155139",
        code: "155139",
        name: "LED DELL E2225HSM 22 VA FHD IPS",
        category: "TFT",
        brand: "Dell",
        description: "FHD IPS LED monitor HDMI DisplayPort",
      }),
      fakeProduct({
        id: "155140",
        code: "155140",
        name: "LED DELL 20TN HD+",
        category: "TFT",
        brand: "Dell",
        description: "HD+ TN monitor HDMI DisplayPort",
      }),
      fakeProduct({
        id: "147677",
        code: "147677",
        name: "DELL 24 INCH MONITOR",
        category: "TFT",
        brand: "Dell",
        description: "LCD monitor HDMI DisplayPort",
      }),
      fakeProduct({
        id: "148934",
        code: "148934",
        name: "LG 24INCH LCD MONITOR",
        category: "TFT",
        brand: "LG",
        description: "LCD HDMI DisplayPort",
      }),
    ];
    const line =
      "24-inch FHD IPS monitor with HDMI and DisplayPort";
    const matches = matchProductsToRfqItems(ticketCatalog, {
      parsedSpecs: {
        items: [{ description: line, quantity: 15, unit: "pcs" }],
      },
    });
    const codes = matches[0]?.matches.map((m) => m.product.code) || [];
    expect(codes[0]).toMatch(/^(147677|148934|MON-24-DP)$/);
    expect(codes).not.toContain("155139");
    expect(codes).not.toContain("155140");
  });

  it("KAN-10: prefers 24-inch HDMI+DP over a 22-inch Dell for a 24-inch request", () => {
    const withDell = [
      ...catalog,
      fakeProduct({
        id: "dell22",
        code: "DELL-22",
        name: "Dell 22 inch FHD Monitor HDMI",
        category: "TFT",
        brand: "Dell",
        description: "Dell 22 inch FHD monitor HDMI",
      }),
      fakeProduct({
        id: "dell24",
        code: "DELL-24",
        name: "Dell 24 inch FHD Monitor HDMI DisplayPort",
        category: "TFT",
        brand: "Dell",
        description: "Dell 24 inch FHD, HDMI + DisplayPort",
      }),
    ];
    const matches = matchProductsToRfqItems(withDell, {
      parsedSpecs: {
        items: [
          {
            description: '24" FHD monitor, HDMI+DP',
            quantity: 10,
            unit: "pcs",
          },
        ],
      },
    });
    const top = matches[0]?.matches[0]?.product.code;
    expect(top === "DELL-24" || top === "MON-24-DP").toBe(true);
    expect(matches[0]?.matches.every((m) => m.product.code !== "DELL-22")).toBe(true);
    expect(
      catalogBindingLooksMismatched(
        '24" FHD monitor, HDMI+DP',
        "Dell 22 inch FHD Monitor HDMI"
      )
    ).toBe(true);
  });

  it("KAN-10: does not bind HDMI+VGA when the RFQ asks for DisplayPort", () => {
    const matches = matchProductsToRfqItems(catalog, {
      parsedSpecs: {
        items: [
          {
            description: "24-inch FHD IPS monitor HDMI+DisplayPort",
            quantity: 15,
            unit: "pcs",
          },
        ],
      },
    });
    expect(matches[0]?.matches[0]?.product.code).toBe("MON-24-DP");
    expect(matches[0]?.matches.every((m) => m.product.code !== "MON-24-VGA")).toBe(true);
    expect(
      catalogBindingLooksMismatched(
        "24-inch FHD IPS monitor HDMI+DisplayPort",
        "24 inch FHD monitor, HDMI + VGA"
      )
    ).toBe(true);
  });

  it("KAN-10: rejects seed MON-24-FHD for a 24-inch HDMI+DisplayPort monitor (Q-2026-0100)", () => {
    const withSeedFhd = [
      ...catalog,
      fakeProduct({
        id: "mon24fhd",
        code: "MON-24-FHD",
        name: "24 inch Full HD Monitor",
        category: "TFT",
        description: "24 inch IPS FHD monitor, HDMI + VGA, 75Hz",
      }),
    ];
    const requirement =
      '24-inch Full HD IPS monitor (HDMI + DisplayPort)';
    const matches = matchProductsToRfqItems(withSeedFhd, {
      parsedSpecs: {
        items: [
          {
            description: requirement,
            quantity: 15,
            unit: "pcs",
            lineNumber: 3,
          },
        ],
      },
    });
    expect(matches[0]?.matches[0]?.product.code).toBe("MON-24-DP");
    expect(
      matches[0]?.matches.every((m) => m.product.code !== "MON-24-FHD")
    ).toBe(true);
    expect(shouldAutoBindCatalogMatch(matches[0]?.matches[0], requirement)).toBe(
      true
    );
    const fhdOnly = withSeedFhd.filter((p) => p.code === "MON-24-FHD");
    const fhdMatch = matchProductsToRfqItems(fhdOnly, {
      parsedSpecs: {
        items: [{ description: requirement, quantity: 15, unit: "pcs" }],
      },
    });
    expect(fhdMatch[0]?.matches).toHaveLength(0);
  });

  it("prefers HDMI cable 3 m over HDMI CABLE 1 when RFQ asks for 3m", () => {
    const hdmiCatalog = [
      fakeProduct({
        id: "hdmi-1",
        code: "147513",
        name: "HDMI CABLE 1",
        category: "CABLE",
        description: "HDMI cable 1 meter",
      }),
      fakeProduct({
        id: "hdmi-3",
        code: "151455",
        name: "HDMI CABLE 3 METER",
        category: "CABLE",
        description: "HDMI cable 3 meter",
      }),
    ];
    const matches = matchProductsToRfqItems(hdmiCatalog, {
      parsedSpecs: {
        items: [{ description: "HDMI cable 3m", quantity: 5, unit: "pcs" }],
      },
    });
    expect(matches[0]?.matches[0]?.product.code).toBe("151455");
    expect(matches[0]?.matches[0]?.score).toBeGreaterThan(
      matches[0]?.matches.find((m) => m.product.code === "147513")?.score ?? 0
    );
  });

  it("KAN-57: flags a 22-inch FHD suggestion against a 27-inch QHD request", () => {
    const matches = matchProductsToRfqItems(catalog, {
      parsedSpecs: {
        items: [
          {
            description: "27-inch QHD monitor",
            quantity: 4,
            unit: "pcs",
          },
        ],
      },
    });
    expect(matches[0]?.matches[0]?.product.code).toBe("MON-27-QHD");
    expect(matches[0]?.matches.every((m) => m.product.code !== "MON-22-FHD")).toBe(true);
    expect(
      catalogBindingLooksMismatched("27-inch QHD monitor", "22 inch FHD LED monitor")
    ).toBe(true);
    expect(
      catalogBindingLooksMismatched("24-inch FHD monitor", "24 inch UHD 4K monitor")
    ).toBe(true);
  });
});

describe("live RFQ regression fixtures (L-2026-00031/32/34/36)", () => {
  const liveCatalog = [
    ...catalog,
    fakeProduct({
      id: "io-box",
      code: "151093",
      name: "Cat 6 I/O BOX",
      category: "CABLE",
      description: "Cat6 wall mount I/O box",
    }),
    fakeProduct({
      id: "cat6-roll",
      code: "151276",
      name: "CAT6 CABLE",
      category: "CABLE",
      description: "Cat6 ethernet UTP cable",
    }),
    fakeProduct({
      id: "cat6-bulk",
      code: "147712",
      name: "CABLE CAT6 305MTR BOX",
      category: "CABLE",
      description: "Cat6 ethernet wire roll 305 meter",
    }),
    fakeProduct({
      id: "rack-9u",
      code: "149801",
      name: "9U WALL MOUNT NETWORK RACK",
      category: "NETWORKING",
      description: "9U wall mount server rack cabinet",
    }),
    fakeProduct({
      id: "rack-12u",
      code: "149802",
      name: "12U WALL MOUNT RACK",
      category: "NETWORKING",
      description: "12U wall mount rack",
    }),
    fakeProduct({
      id: "dell22",
      code: "155139",
      name: 'DELL 22" FHD IPS MONITOR',
      category: "TFT",
      brand: "Dell",
      description: "Dell 22 inch FHD IPS monitor",
    }),
    fakeProduct({
      id: "dell24",
      code: "155140",
      name: 'DELL 24" FHD IPS MONITOR',
      category: "TFT",
      brand: "Dell",
      description: "Dell 24 inch FHD IPS monitor HDMI DP",
    }),
    fakeProduct({
      id: "commscope-cat6",
      code: "151901",
      name: "COMMSCOPE CAT6 PATCH CORD 1M",
      category: "CABLE",
      brand: "Commscope",
      description: "Cat6 patch cord 1 meter",
    }),
    fakeProduct({
      id: "hp-mouse",
      code: "151806",
      name: "HP WIRELESS MOUSE",
      category: "Misc",
      brand: "HP",
      description: "HP wireless optical mouse",
    }),
    fakeProduct({
      id: "logitech-mouse",
      code: "147500",
      name: "LOGITECH WIRELESS MOUSE",
      category: "Misc",
      brand: "Logitech",
      description: "Logitech wireless mouse",
    }),
  ];

  const cases = [
    {
      description: "CAT6 Wire",
      expectOneOf: ["151276", "147712"],
      reject: ["151093", "147529", "151492", "151900"],
    },
    {
      description: "Rack",
      expectOneOf: ["149801", "149802"],
      reject: ["147529"],
    },
    {
      description: "Rack 9U",
      expectCode: "149801",
      reject: ["147529", "149802"],
    },
    {
      description: "24 inch FHD IPS monitor",
      expectOneOf: ["155140", "MON-24-DP", "DELL-24"],
      reject: ["155139", "MON-22-FHD"],
    },
    {
      description: "Commscope CAT6 patch cord 1m",
      brand: "Commscope",
      expectOneOf: ["151901", "151900"],
      reject: ["147712", "151093"],
    },
    {
      description: "HP wireless mouse",
      expectCode: "151806",
      reject: [],
    },
  ] as const;

  for (const row of cases) {
    it(`matches ${row.description}`, () => {
      const matches = matchProductsToRfqItems(liveCatalog, {
        parsedSpecs: {
          items: [
            {
              description: row.description,
              quantity: 1,
              unit: "pcs",
              ...("brand" in row && row.brand ? { brand: row.brand } : {}),
            },
          ],
        },
      });
      const top = matches[0]?.matches[0]?.product.code;
      if ("expectCode" in row && row.expectCode) {
        expect(top).toBe(row.expectCode);
      } else if ("expectOneOf" in row) {
        expect(row.expectOneOf.includes(top || "")).toBe(true);
      }
      for (const code of row.reject) {
        expect(matches[0]?.matches.every((m) => m.product.code !== code)).toBe(true);
      }
    });
  }

  it("inverted-index top-5 stays aligned with full-scan top-5", () => {
    const samples = [
      "CAT6 Wire",
      "Rack 9U",
      "24 inch FHD IPS monitor",
      "16-port switch",
      "HP wireless mouse",
    ];
    const ctx = buildCatalogMatchContext(liveCatalog);
    for (const text of samples) {
      const matches = matchProductsToRfqItems(liveCatalog, {
        parsedSpecs: { items: [{ description: text, quantity: 1, unit: "pcs" }] },
      });
      const keywords = matches[0]?.keywords || [];
      const input = { keywords, constraintText: text };
      const pre = retrieveCatalogCandidates(ctx, input, 5).map((m) => m.product.id);
      const full = retrieveCatalogCandidatesFullScan(ctx, input, 5).map((m) => m.product.id);
      expect(pre).toEqual(full);
    }
  });

  it("puts the auto-selected catalog row first in the workspace list", () => {
    const matches = matchProductsToRfqItems(liveCatalog, {
      parsedSpecs: {
        items: [{ description: "HP wireless mouse", quantity: 1, unit: "pcs" }],
      },
    });
    const line = matches[0]?.matches || [];
    const ordered = sortMatchesForWorkspace(line, "HP wireless mouse", {
      stockLookup: (id) => (id === "147500" ? 12 : 2),
    });
    expect(ordered[0]?.product.code).toBe("151806");
  });
});

describe("applyRerankOrder", () => {
  it("KAN-46: orders AI-kept suggestions by the displayed score", () => {
    const low = {
      score: 47,
      matchedTokens: ["lg"],
      product: {
        id: "low",
        code: "LG-A",
        name: "LG 27 low",
        description: "",
        unit: "pcs",
        offerPrice: 1,
        lastPrice: null,
        taxRate: 18,
      },
    };
    const high = {
      score: 57,
      matchedTokens: ["lg"],
      product: {
        id: "high",
        code: "LG-B",
        name: "LG 27 high",
        description: "",
        unit: "pcs",
        offerPrice: 1,
        lastPrice: null,
        taxRate: 18,
      },
    };
    const ordered = applyRerankOrder([low, high], ["low", "high"]);
    expect(ordered.map((match) => match.product.id)).toEqual(["high", "low"]);
  });
});
