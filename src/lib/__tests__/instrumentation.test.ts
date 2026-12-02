import { afterEach, describe, expect, it, vi } from "vitest";

describe("instrumentation register", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("starts catalog warm without awaiting and pre-warms org context", async () => {
    const warmActiveCatalog = vi.fn();
    const getDefaultOrgContext = vi.fn(async () => ({ warehouseId: "wh-1" }));
    vi.doMock("@/lib/active-catalog", () => ({ warmActiveCatalog }));
    vi.doMock("@/lib/accounting/context", () => ({ getDefaultOrgContext }));

    vi.stubGlobal("process", {
      ...process,
      env: { ...process.env, NEXT_RUNTIME: "nodejs" },
    });

    const { register } = await import("@/instrumentation");
    await register();

    expect(warmActiveCatalog).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => {
      expect(getDefaultOrgContext).toHaveBeenCalledTimes(1);
    });
  });
});