/** Kick off catalog (and cheap org context) warm on Node server boot — never block startup. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  await import("@/lib/db-context-node");
  const {
    catalogWarmReady,
    peekActiveCatalogProducts,
    warmActiveCatalog,
    warmCatalogMatchRetrieval,
  } = await import("@/lib/active-catalog");
  warmActiveCatalog();
  void (async () => {
    try {
      const { prisma } = await import("@/lib/prisma");
      await prisma.$connect();
      const { getDefaultOrgContext } = await import("@/lib/accounting/context");
      const ctx = await getDefaultOrgContext();
      const stockWarmStart = performance.now();
      await catalogWarmReady;
      const products = peekActiveCatalogProducts() ?? [];
      const sampleIds = products.slice(0, 32).map((p) => p.id);
      const { warmCatalogStockBatchQuery } = await import(
        "@/lib/inventory-stock-lookup"
      );
      await warmCatalogStockBatchQuery(sampleIds, ctx.warehouseId);
      await warmCatalogMatchRetrieval();
      console.info(
        `[boot-warm] prisma+stock+match ms=${(performance.now() - stockWarmStart).toFixed(0)} products=${sampleIds.length}`
      );
    } catch (err) {
      console.warn("[boot-warm] prisma+stock failed", err);
    }
  })();
}