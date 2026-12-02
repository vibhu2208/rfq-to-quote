import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Product } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { buildCatalogMatchContext, matchProductsToRfqItems } from "@/lib/product-match";
import { retrieveCatalogMatchPhase } from "@/lib/hybrid-catalog-match";
import { invalidateWorkspaceMatchCache } from "@/lib/rfq-workspace-match-cache";

function seededCatalog(size: number): Product[] {
  const rows: Product[] = [];
  for (let i = 0; i < size; i++) {
    rows.push({
      id: `sku-${i}`,
      code: `SKU-${i}`,
      name: `Network switch ${i}-port`,
      description: `Managed switch ${8 + (i % 40)} ports PoE`,
      unit: "nos",
      uqc: "NOS",
      hsnCode: null,
      productType: "GOODS",
      sourceProductId: `sku-${i}`,
      modelNo: null,
      partNo: null,
      commCode: null,
      category: "NETWORKING",
      subCategory: null,
      brand: "Syrotech",
      batchNo: null,
      popularCode: null,
      photoPath: null,
      gstTaxName: null,
      mrp: null,
      lastPrice: new Decimal(4500 + i),
      lastPricedAt: null,
      openingStock: new Decimal(0),
      isStockable: true,
      sourceGender: null,
      masterData: {},
      basePrice: new Decimal(3200 + i),
      offerPrice: new Decimal(4500 + i),
      taxRate: new Decimal(18),
      taxCategory: "GST18",
      active: true,
      organisationId: "org1",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }
  return rows;
}

describe("drawer-style convert match timing", () => {
  beforeEach(() => {
    invalidateWorkspaceMatchCache("timing-rfq");
  });

  it("partial retrieval is faster than full-line hybrid retrieval on seeded catalog", () => {
    const catalog = seededCatalog(2500);
    const ctx = buildCatalogMatchContext(catalog);
    const rfq = {
      parsedCategory: "NETWORKING",
      parsedSpecs: {
        items: Array.from({ length: 8 }, (_, n) => ({
          lineNumber: n + 1,
          description: `${24 + n * 4}-port PoE switch`,
          quantity: 1,
          unit: "nos",
        })),
      },
      subject: "Networking RFQ",
      rawText: "",
    };

    const fullT0 = performance.now();
    retrieveCatalogMatchPhase(catalog, rfq, ctx);
    const fullMs = performance.now() - fullT0;

    const partialT0 = performance.now();
    retrieveCatalogMatchPhase(
      catalog,
      { ...rfq, onlyLineNumbers: [3, 7] },
      ctx
    );
    const partialMs = performance.now() - partialT0;

    expect(partialMs).toBeLessThan(fullMs * 0.45);
    // Document baseline — not a hard SLA in CI, but guards regressions.
    console.info(
      `[convert-drawer-timing] full=${fullMs.toFixed(0)}ms partial=${partialMs.toFixed(0)}ms catalog=${catalog.length}`
    );
  });

  it("prebuilt context avoids rebuilding index on each line (drawer cold path)", () => {
    const catalog = seededCatalog(500);
    const ctx = buildCatalogMatchContext(catalog);
    const input = {
      parsedCategory: "NETWORKING",
      parsedSpecs: {
        items: [
          {
            lineNumber: 1,
            description: "24-port PoE managed switch",
            quantity: 1,
            unit: "nos",
          },
        ],
      },
      subject: "Networking",
      rawText: "",
    };
    const t0 = performance.now();
    const rows = matchProductsToRfqItems(catalog, input, 20, ctx);
    const ms = performance.now() - t0;
    expect(rows[0]?.matches[0]?.product.id).toBeTruthy();
    expect(ms).toBeLessThan(250);
  });
});