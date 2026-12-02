/** Kick off catalog (and cheap org context) warm on Node server boot — never block startup. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { warmActiveCatalog } = await import("@/lib/active-catalog");
  warmActiveCatalog();
  void (async () => {
    try {
      const { prisma } = await import("@/lib/prisma");
      await prisma.$connect();
      const { getDefaultOrgContext } = await import("@/lib/accounting/context");
      const ctx = await getDefaultOrgContext();
      const stockWarmStart = performance.now();
      await prisma.stockBalance.findFirst({
        where: { warehouseId: ctx.warehouseId },
        select: { id: true },
      });
      console.info(
        `[boot-warm] prisma+stock ms=${(performance.now() - stockWarmStart).toFixed(0)}`
      );
    } catch (err) {
      console.warn("[boot-warm] prisma+stock failed", err);
    }
  })();
}