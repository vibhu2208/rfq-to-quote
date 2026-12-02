import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/quotes";
import { getDefaultOrgContext } from "@/lib/accounting/context";

export type StockLookupTimingBreakdown = {
  orgMs: number;
  queryMs: number;
  foldMs: number;
  productCount: number;
};

/** Same shape as convert-quote stock query — precompile plans after catalog warm. */
export async function warmCatalogStockBatchQuery(
  productIds: string[],
  warehouseId: string
): Promise<void> {
  const ids = [...new Set(productIds.filter(Boolean))].slice(0, 32);
  if (ids.length === 0) return;
  await prisma.stockBalance.findMany({
    where: {
      warehouseId,
      productId: { in: ids },
      product: { active: true, productType: "GOODS" },
    },
    select: {
      productId: true,
      quantityOnHand: true,
      product: { select: { openingStock: true } },
    },
    take: 1,
  });
}

/** On-hand qty for auto-bind (RFQ quote paths), aligned with /api/inventory/balances?map=1. */
export async function loadCatalogStockByProductIds(
  productIds: string[],
  opts?: {
    warehouseId?: string;
    timings?: StockLookupTimingBreakdown;
    logLabel?: string;
  }
): Promise<Map<string, number>> {
  const ids = [...new Set(productIds.filter(Boolean))];
  if (ids.length === 0) return new Map();

  const t0 = performance.now();
  let warehouseId = opts?.warehouseId;
  let orgMs = 0;
  if (!warehouseId) {
    const orgT0 = performance.now();
    warehouseId = (await getDefaultOrgContext()).warehouseId;
    orgMs = performance.now() - orgT0;
  }
  const queryT0 = performance.now();
  const rows = await prisma.stockBalance.findMany({
    where: {
      warehouseId,
      productId: { in: ids },
      product: { active: true, productType: "GOODS" },
    },
    select: {
      productId: true,
      quantityOnHand: true,
      product: { select: { openingStock: true } },
    },
  });
  const queryMs = performance.now() - queryT0;
  const foldT0 = performance.now();
  const map = new Map<string, number>();
  for (const row of rows) {
    const onHand = decimalToNumber(row.quantityOnHand);
    const opening = decimalToNumber(row.product.openingStock);
    map.set(row.productId, onHand > 0 ? onHand : opening > 0 ? opening : onHand);
  }
  const foldMs = performance.now() - foldT0;
  if (opts?.timings) {
    opts.timings.orgMs = orgMs;
    opts.timings.queryMs = queryMs;
    opts.timings.foldMs = foldMs;
    opts.timings.productCount = ids.length;
  }
  if (opts?.logLabel) {
    console.info(
      `[stock-lookup] ${opts.logLabel} products=${ids.length} org=${orgMs.toFixed(0)}ms query=${queryMs.toFixed(0)}ms fold=${foldMs.toFixed(0)}ms total=${(performance.now() - t0).toFixed(0)}ms`
    );
  }
  return map;
}