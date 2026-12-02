import { afterEach, describe, expect, it, vi } from "vitest";

describe("instrumentation register", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("starts catalog warm without awaiting and pre-warms prisma, org, and stock", async () => {
    const warmActiveCatalog = vi.fn();
    const warmCatalogMatchRetrieval = vi.fn(async () => undefined);
    const catalogWarmReady = Promise.resolve();
    const peekActiveCatalogProducts = vi.fn(() => [{ id: "p-1" }]);
    const getDefaultOrgContext = vi.fn(async () => ({ warehouseId: "wh-1" }));
    const connect = vi.fn(async () => undefined);
    const stockFindMany = vi.fn(async () => []);
    const warmCatalogStockBatchQuery = vi.fn(async () => undefined);
    vi.doMock("@/lib/active-catalog", () => ({
      warmActiveCatalog,
      catalogWarmReady,
      peekActiveCatalogProducts,
      warmCatalogMatchRetrieval,
    }));
    vi.doMock("@/lib/inventory-stock-lookup", () => ({ warmCatalogStockBatchQuery }));
    vi.doMock("@/lib/accounting/context", () => ({ getDefaultOrgContext }));
    vi.doMock("@/lib/prisma", () => ({
      prisma: {
        $connect: connect,
        stockBalance: { findMany: stockFindMany },
      },
    }));

    vi.stubGlobal("process", {
      ...process,
      env: { ...process.env, NEXT_RUNTIME: "nodejs" },
    });

    const { register } = await import("@/instrumentation");
    await register();

    expect(warmActiveCatalog).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => {
      expect(connect).toHaveBeenCalledTimes(1);
      expect(getDefaultOrgContext).toHaveBeenCalledTimes(1);
      expect(warmCatalogStockBatchQuery).toHaveBeenCalledWith(["p-1"], "wh-1");
      expect(warmCatalogMatchRetrieval).toHaveBeenCalledTimes(1);
    });
  });
});