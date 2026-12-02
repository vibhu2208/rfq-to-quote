import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Product } from "@prisma/client";
import {
  consumeLastCatalogLoadMs,
  consumeRequestCatalogWaitMs,
  getCatalogProductsForWorkspaceMatch,
  invalidateActiveCatalogCache,
  loadActiveCatalogForMatch,
} from "@/lib/active-catalog";

const catalogFixtures = vi.hoisted((): Product[] => [
  {
    id: "p-1",
    code: "C1",
    name: "Sample",
    description: "Sample",
    unit: "nos",
    offerPrice: 1 as unknown as Product["offerPrice"],
    lastPrice: null,
    basePrice: 1 as unknown as Product["basePrice"],
    mrp: null,
    taxRate: 18 as unknown as Product["taxRate"],
    brand: "X",
    category: "MISC",
    subCategory: null,
    modelNo: null,
    partNo: null,
    popularCode: null,
    commCode: null,
    sourceProductId: "p-1",
    active: true,
  } as Product,
]);

vi.mock("@/lib/prisma", () => ({
  prisma: {
    product: {
      aggregate: vi.fn(async () => ({
        _max: { updatedAt: new Date("2026-06-01T00:00:00.000Z") },
        _count: { _all: 1 },
      })),
      findMany: vi.fn(async () => catalogFixtures),
    },
  },
}));

describe("active catalog request timing", () => {
  beforeEach(async () => {
    invalidateActiveCatalogCache();
    await loadActiveCatalogForMatch();
    consumeLastCatalogLoadMs();
  });

  it("serves warm catalog with zero db load and near-zero wait", async () => {
    await getCatalogProductsForWorkspaceMatch();
    expect(consumeLastCatalogLoadMs()).toBe(0);
    expect(consumeRequestCatalogWaitMs()).toBeLessThan(5);
  });
});