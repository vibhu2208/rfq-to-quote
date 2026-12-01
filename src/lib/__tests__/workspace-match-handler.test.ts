import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Product } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { buildCatalogMatchContext, matchProductsToRfqItems } from "@/lib/product-match";
import {
  getWorkspaceCatalogMatch,
  invalidateWorkspaceMatchCache,
} from "@/lib/rfq-workspace-match-cache";
import { sortMatchesByScore } from "@/lib/rfq-workspace";

vi.mock("@/lib/active-catalog", () => ({
  loadActiveCatalogForMatch: vi.fn(),
  getActiveCatalogMatchContext: vi.fn(),
  activeCatalogFingerprint: vi.fn(() => "fixture"),
  ensureActiveCatalogWarm: vi.fn(),
  catalogWarmReady: Promise.resolve(),
  consumeLastCatalogLoadMs: vi.fn(() => 0),
}));

const goldenFixture: Product[] = [
  {
    id: "151276",
    code: "151276",
    name: "CAT6 CABLE",
    description: "Cat6 UTP cable",
    unit: "pcs",
    uqc: "NOS",
    hsnCode: null,
    productType: "GOODS",
    sourceProductId: "151276",
    modelNo: null,
    partNo: null,
    commCode: null,
    category: "CABLE",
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
  },
  {
    id: "151097",
    code: "151097",
    name: "RACK 9U",
    description: "9U network rack",
    unit: "pcs",
    uqc: "NOS",
    hsnCode: null,
    productType: "GOODS",
    sourceProductId: "151097",
    modelNo: null,
    partNo: null,
    commCode: null,
    category: "NETWORKING",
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
  },
  {
    id: "147656",
    code: "147656",
    name: "D-LINK FACE PLATE",
    description: "Keystone face plate",
    unit: "pcs",
    uqc: "NOS",
    hsnCode: null,
    productType: "GOODS",
    sourceProductId: "147656",
    modelNo: null,
    partNo: null,
    commCode: null,
    category: "CABLE",
    subCategory: null,
    brand: "D-Link",
    batchNo: null,
    popularCode: null,
    photoPath: null,
    gstTaxName: null,
    mrp: null,
    lastPrice: null,
    lastPricedAt: null,
    openingStock: new Decimal(50),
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
  },
  {
    id: "151425",
    code: "151425",
    name: "PVC BOX",
    description: "PVC wall box",
    unit: "pcs",
    uqc: "NOS",
    hsnCode: null,
    productType: "GOODS",
    sourceProductId: "151425",
    modelNo: null,
    partNo: null,
    commCode: null,
    category: "CABLE",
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
  },
  {
    id: "147521",
    code: "147521",
    name: "CABLE CAT6 150MTR BOX",
    description: "Cat6 bulk cable 150m box",
    unit: "pcs",
    uqc: "NOS",
    hsnCode: null,
    productType: "GOODS",
    sourceProductId: "147521",
    modelNo: null,
    partNo: null,
    commCode: null,
    category: "CABLE",
    subCategory: null,
    brand: null,
    batchNo: null,
    popularCode: null,
    photoPath: null,
    gstTaxName: null,
    mrp: null,
    lastPrice: null,
    lastPricedAt: null,
    openingStock: new Decimal(50),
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
  },
];

function withNoiseCatalog(size: number): Product[] {
  const rows: Product[] = [...goldenFixture];
  for (let i = 0; i < size; i++) {
    rows.push({
      ...goldenFixture[0],
      id: `noise-${i}`,
      code: `N-${i}`,
      name: `MISC CABLE PATCH ITEM ${i}`,
      description: `Generic cable accessory noise product ${i}`,
      category: "CABLE",
      sourceProductId: `N-${i}`,
    });
  }
  return rows;
}

describe("getWorkspaceCatalogMatch handler path", () => {
  beforeEach(async () => {
    const activeCatalog = await import("@/lib/active-catalog");
    const ctx = buildCatalogMatchContext(goldenFixture);
    vi.mocked(activeCatalog.loadActiveCatalogForMatch).mockResolvedValue(goldenFixture);
    vi.mocked(activeCatalog.getActiveCatalogMatchContext).mockReturnValue(ctx);
    invalidateWorkspaceMatchCache("rfq-1");
  });

  it("runs hybrid match through workspace cache with skipAi", async () => {
    const rfq = {
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      parsedCategory: "CABLE",
      parsedSpecs: {
        items: [{ description: "Rack 9U", quantity: 1, unit: "pcs", lineNumber: 1 }],
      },
      subject: "Racks",
      rawText: "Line 1 Rack 9U",
    };
    const first = await getWorkspaceCatalogMatch("rfq-1", rfq, { skipAi: true });
    expect(first.itemMatches[0]?.matches[0]?.product.code).toBe("151097");

    const noisy = withNoiseCatalog(2800);
    const noisyCtx = buildCatalogMatchContext(noisy);
    const activeCatalog = await import("@/lib/active-catalog");
    vi.mocked(activeCatalog.loadActiveCatalogForMatch).mockResolvedValue(noisy);
    vi.mocked(activeCatalog.getActiveCatalogMatchContext).mockReturnValue(noisyCtx);
    invalidateWorkspaceMatchCache("rfq-1");

    const second = await getWorkspaceCatalogMatch("rfq-noisy", rfq, { skipAi: true });
    expect(second.itemMatches[0]?.matches[0]?.product.code).toBe("151097");
    expect(
      second.itemMatches[0]?.matches.every((m) => m.product.code !== "147656")
    ).toBe(true);
  });

  it("golden: Rack prefers enclosure over rack server and face plate", async () => {
    const extra = [
      ...goldenFixture,
      {
        ...goldenFixture[0],
        id: "147823",
        code: "147823",
        name: "Dell R540-2U Rack Server",
        description: "2U rack server",
        category: "SERVER",
        sourceProductId: "147823",
      },
      {
        ...goldenFixture[0],
        id: "147656",
        code: "147656",
        name: "D-LINK FACE PLATE",
        description: "face plate",
        category: "CABLE",
        sourceProductId: "147656",
      },
    ];
    const ctx = buildCatalogMatchContext(extra);
    const activeCatalog = await import("@/lib/active-catalog");
    vi.mocked(activeCatalog.loadActiveCatalogForMatch).mockResolvedValue(extra);
    vi.mocked(activeCatalog.getActiveCatalogMatchContext).mockReturnValue(ctx);
    invalidateWorkspaceMatchCache("rack-golden");
    const rfq = {
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      parsedCategory: "NETWORKING",
      parsedSpecs: {
        items: [{ description: "Rack", quantity: 1, unit: "pcs", lineNumber: 1 }],
      },
      subject: "Rack",
      rawText: "Rack",
    };
    const out = await getWorkspaceCatalogMatch("rack-golden", rfq, { skipAi: true });
    expect(["151097", "147547", "151120"]).toContain(
      out.itemMatches[0]?.matches[0]?.product.code
    );
  });

  it("returns identical weighted matches on two handler calls", async () => {
    const rfq = {
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      parsedCategory: "NETWORKING",
      parsedSpecs: {
        items: [{ description: "Rack", quantity: 1, unit: "pcs", lineNumber: 1 }],
      },
      subject: "Rack",
      rawText: "Rack",
    };
    const first = await getWorkspaceCatalogMatch("det-rack", rfq, { skipAi: true });
    const second = await getWorkspaceCatalogMatch("det-rack", rfq, { skipAi: true });
    expect(JSON.stringify(first.itemMatches)).toBe(JSON.stringify(second.itemMatches));
  });

  it("golden: bare Rack never picks D-LINK IO PORT", async () => {
    const extra = [
      ...goldenFixture,
      {
        ...goldenFixture[0],
        id: "147688",
        code: "147688",
        name: "D-LINK IO PORT",
        description: "Keystone I/O port",
        category: "CABLE",
        sourceProductId: "147688",
      },
      {
        ...goldenFixture[0],
        id: "154051",
        code: "154051",
        name: "NETWORKING RACK - 2U (84733099)",
        description: "2U networking rack",
        category: "NETWORKING",
        sourceProductId: "154051",
      },
    ];
    const ctx = buildCatalogMatchContext(extra);
    const activeCatalog = await import("@/lib/active-catalog");
    vi.mocked(activeCatalog.loadActiveCatalogForMatch).mockResolvedValue(extra);
    vi.mocked(activeCatalog.getActiveCatalogMatchContext).mockReturnValue(ctx);
    invalidateWorkspaceMatchCache("rack-io");
    const rfq = {
      updatedAt: new Date("2026-01-03T00:00:00.000Z"),
      parsedCategory: "NETWORKING",
      parsedSpecs: {
        items: [{ description: "Rack", quantity: 1, unit: "pcs", lineNumber: 1 }],
      },
      subject: "Rack",
      rawText: "Rack",
    };
    const out = await getWorkspaceCatalogMatch("rack-io", rfq, { skipAi: true });
    const top = out.itemMatches[0]?.matches[0]?.product.code;
    expect(top).not.toBe("147688");
    expect(["151097", "154051"]).toContain(top);
  });

  it("golden: bare Rack never picks optical interconnect or access point", async () => {
    const extra = [
      ...goldenFixture,
      {
        ...goldenFixture[0],
        id: "147757",
        code: "147757",
        name: "D-LINK OPTICAL FIBER INTERCONNECT",
        description: "Fiber interconnect",
        category: "NETWORKING",
        sourceProductId: "147757",
      },
      {
        ...goldenFixture[0],
        id: "147807",
        code: "147807",
        name: "DAP-2660 access point",
        description: "Wireless access point",
        category: "NETWORKING",
        sourceProductId: "147807",
      },
      {
        ...goldenFixture[0],
        id: "154051",
        code: "154051",
        name: "NETWORKING RACK - 2U (84733099)",
        description: "2U networking rack",
        category: "NETWORKING",
        sourceProductId: "154051",
      },
    ];
    const ctx = buildCatalogMatchContext(extra);
    const activeCatalog = await import("@/lib/active-catalog");
    vi.mocked(activeCatalog.loadActiveCatalogForMatch).mockResolvedValue(extra);
    vi.mocked(activeCatalog.getActiveCatalogMatchContext).mockReturnValue(ctx);
    invalidateWorkspaceMatchCache("rack-bare");
    const rfq = {
      updatedAt: new Date("2026-01-04T00:00:00.000Z"),
      parsedCategory: "NETWORKING",
      parsedSpecs: {
        items: [{ description: "Rack", quantity: 1, unit: "pcs", lineNumber: 1 }],
      },
      subject: "Rack",
      rawText: "Rack",
    };
    const out = await getWorkspaceCatalogMatch("rack-bare", rfq, { skipAi: true });
    const top = out.itemMatches[0]?.matches[0]?.product.code;
    expect(top).not.toBe("147757");
    expect(top).not.toBe("147807");
    expect(["151097", "154051"]).toContain(top);
  });

  it("golden: CAT6 Wire beats telephone wire", async () => {
    const extra = [
      ...goldenFixture,
      {
        ...goldenFixture[0],
        id: "151358",
        code: "151358",
        name: "TELEPHONE WIRE",
        description: "Telephone wire spool",
        category: "CABLE",
        sourceProductId: "151358",
      },
      {
        ...goldenFixture[0],
        id: "151492",
        code: "151492",
        name: "CAT6 I/O",
        description: "Cat6 I/O module",
        category: "CABLE",
        sourceProductId: "151492",
      },
      {
        ...goldenFixture[0],
        id: "151900",
        code: "151900",
        name: "CAT6 PATCH CORD 1 MTR COMMSCOPE",
        description: "Cat6 patch cord 1 meter",
        category: "CABLE",
        sourceProductId: "151900",
      },
    ];
    const ctx = buildCatalogMatchContext(extra);
    const activeCatalog = await import("@/lib/active-catalog");
    vi.mocked(activeCatalog.loadActiveCatalogForMatch).mockResolvedValue(extra);
    vi.mocked(activeCatalog.getActiveCatalogMatchContext).mockReturnValue(ctx);
    invalidateWorkspaceMatchCache("cat6-golden");
    const rfq = {
      updatedAt: new Date("2026-01-02T00:00:00.000Z"),
      parsedCategory: "CABLE",
      parsedSpecs: {
        items: [{ description: "CAT6 Wire", quantity: 1, unit: "pcs", lineNumber: 1 }],
      },
      subject: "Cable",
      rawText: "CAT6 Wire",
    };
    const out = await getWorkspaceCatalogMatch("cat6-golden", rfq, { skipAi: true });
    expect(out.itemMatches[0]?.matches[0]?.product.code).toBe("151276");
    expect(out.itemMatches[0]?.matches[0]?.product.code).not.toBe("151492");
    expect(out.itemMatches[0]?.matches[0]?.product.code).not.toBe("151900");
  });

  it("keeps PVC BOX ahead of stocked bulk when scores diverge", () => {
    const items = matchProductsToRfqItems(goldenFixture, {
      parsedSpecs: { items: [{ description: "PVC BOX", quantity: 1, unit: "pcs" }] },
    });
    const matches = items[0]?.matches || [];
    const ordered = sortMatchesByScore(matches, (id) =>
      id === "151425" ? 0 : id === "147521" ? 50 : 5
    );
    expect(ordered[0]?.product.code).toBe("151425");
  });
});