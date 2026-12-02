import { afterEach, describe, expect, it, vi } from "vitest";

describe("instrumentation register", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("starts catalog warm without awaiting and pre-warms prisma, org, and stock", async () => {
    const warmActiveCatalog = vi.fn();
    const getDefaultOrgContext = vi.fn(async () => ({ warehouseId: "wh-1" }));
    const connect = vi.fn(async () => undefined);
    const stockFindFirst = vi.fn(async () => ({ id: "sb-1" }));
    vi.doMock("@/lib/active-catalog", () => ({ warmActiveCatalog }));
    vi.doMock("@/lib/accounting/context", () => ({ getDefaultOrgContext }));
    vi.doMock("@/lib/prisma", () => ({
      prisma: {
        $connect: connect,
        stockBalance: { findFirst: stockFindFirst },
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
      expect(stockFindFirst).toHaveBeenCalledTimes(1);
    });
  });
});