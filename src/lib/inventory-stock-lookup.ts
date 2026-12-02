import { prisma } from "@/lib/prisma";
import { decimalToNumber } from "@/lib/quotes";
import { getDefaultOrgContext } from "@/lib/accounting/context";

/** On-hand qty for auto-bind (RFQ quote paths), aligned with /api/inventory/balances?map=1. */
export async function loadCatalogStockByProductIds(
  productIds: string[],
  opts?: { warehouseId?: string }
): Promise<Map<string, number>> {
  const ids = [...new Set(productIds.filter(Boolean))];
  if (ids.length === 0) return new Map();

  const warehouseId =
    opts?.warehouseId ?? (await getDefaultOrgContext()).warehouseId;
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
  const map = new Map<string, number>();
  for (const row of rows) {
    const onHand = decimalToNumber(row.quantityOnHand);
    const opening = decimalToNumber(row.product.openingStock);
    map.set(row.productId, onHand > 0 ? onHand : opening > 0 ? opening : onHand);
  }
  return map;
}