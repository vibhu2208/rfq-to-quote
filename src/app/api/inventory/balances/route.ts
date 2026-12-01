import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { decimalToNumber } from "@/lib/quotes";
import { getDefaultOrgContext } from "@/lib/accounting/context";
import { syncGoodsProductsToWarehouse } from "@/lib/accounting/inventory";

export async function GET(req: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  const t0 = performance.now();
  const url = new URL(req.url);
  const warehouseIdParam = url.searchParams.get("warehouseId");
  const productId = url.searchParams.get("productId");
  const sync = url.searchParams.get("sync") !== "false";
  const mapOnly = url.searchParams.get("map") === "1";

  const ctx = await getDefaultOrgContext();
  const warehouseId = warehouseIdParam || ctx.warehouseId;

  let syncResult = { created: 0, totalGoods: 0 };
  if (sync && !productId) {
    syncResult = await syncGoodsProductsToWarehouse(prisma, {
      warehouseId,
      organisationId: ctx.organisationId,
    });
  }

  // Compact payload for RFQ stock badges — skip joins / decimal-heavy rows.
  if (mapOnly && !productId) {
    const balances = await prisma.stockBalance.findMany({
      where: {
        warehouseId,
        product: { active: true, productType: "GOODS" },
      },
      select: {
        productId: true,
        quantityOnHand: true,
        quantityReserved: true,
        product: { select: { openingStock: true } },
      },
    });
    const map: Record<string, number> = {};
    for (const row of balances) {
      const onHand = decimalToNumber(row.quantityOnHand);
      const reserved = decimalToNumber(row.quantityReserved);
      const available = Math.max(0, onHand - reserved);
      const opening = decimalToNumber(row.product.openingStock);
      map[row.productId] = available > 0 ? available : opening;
    }
    const totalMs = performance.now() - t0;
    console.info(`[inventory-map] total=${totalMs.toFixed(0)}ms rows=${Object.keys(map).length}`);
    const { withServerTiming } = await import("@/lib/server-timing");
    return withServerTiming({ synced: syncResult, map }, { total: totalMs });
  }

  const balances = await prisma.stockBalance.findMany({
    where: {
      warehouseId,
      ...(productId ? { productId } : {}),
      product: { active: true, productType: "GOODS" },
    },
    include: {
      warehouse: { select: { id: true, code: true, name: true } },
      product: { select: { id: true, code: true, name: true, unit: true, productType: true } },
    },
    orderBy: [{ product: { code: "asc" } }],
  });

  return NextResponse.json({
    synced: syncResult,
    balances: balances.map((b) => ({
      ...b,
      quantityOnHand: decimalToNumber(b.quantityOnHand),
      quantityReserved: decimalToNumber(b.quantityReserved),
      averageCost: decimalToNumber(b.averageCost),
      inventoryValue: decimalToNumber(b.inventoryValue),
    })),
  });
}
