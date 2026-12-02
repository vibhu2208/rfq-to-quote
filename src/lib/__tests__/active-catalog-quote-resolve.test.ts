import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Product } from "@prisma/client";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    product: {
      aggregate: vi.fn(),
      findMany: vi.fn(),
    },
  },
}));

import { prisma } from "@/lib/prisma";
import {
  invalidateActiveCatalogCache,
  resolveCatalogProductsForQuote,
} from "@/lib/active-catalog";

describe("resolveCatalogProductsForQuote", () => {
  beforeEach(() => {
    invalidateActiveCatalogCache();
    vi.mocked(prisma.product.aggregate).mockResolvedValue({
      _max: { updatedAt: new Date("2026-01-01") },
      _count: { _all: 2 },
    } as never);
  });

  it("serves ids from the warm catalog without Postgres findMany", async () => {
    const catalog = [
      { id: "p1", name: "One", active: true },
      { id: "p2", name: "Two", active: true },
    ] as Product[];
    vi.mocked(prisma.product.findMany).mockResolvedValue(catalog as never);

    const first = await resolveCatalogProductsForQuote(["p1", "p2"]);
    expect(first.map((p) => p.id)).toEqual(["p1", "p2"]);

    const aggregateAfterWarm = vi.mocked(prisma.product.aggregate).mock.calls.length;
    const findManyCallsAfterWarm = vi.mocked(prisma.product.findMany).mock.calls.length;
    const fromCache = await resolveCatalogProductsForQuote(["p2"]);
    expect(fromCache).toHaveLength(1);
    expect(fromCache[0].id).toBe("p2");
    expect(vi.mocked(prisma.product.aggregate).mock.calls.length).toBe(aggregateAfterWarm);
    expect(vi.mocked(prisma.product.findMany).mock.calls.length).toBe(findManyCallsAfterWarm);
  });

  it("falls back to slim select for ids missing from cache", async () => {
    vi.mocked(prisma.product.findMany)
      .mockResolvedValueOnce([{ id: "p1", name: "One", active: true }] as never)
      .mockResolvedValueOnce([{ id: "inactive", name: "Off", active: false }] as never);

    const result = await resolveCatalogProductsForQuote(["p1", "inactive"]);
    expect(result.map((p) => p.id).sort()).toEqual(["inactive", "p1"]);
    expect(vi.mocked(prisma.product.findMany)).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: { in: ["inactive"] } },
        select: expect.any(Object),
      })
    );
  });
});