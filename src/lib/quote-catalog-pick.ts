import { catalogBaseCost, catalogSellPrice } from "@/lib/product-price-calc";
import { productCatalogMrpValue } from "@/lib/product-list-display";
import { normalizeQuoteUnit } from "@/lib/quote-format";

export type CatalogPickProduct = {
  id: string;
  code?: string;
  sourceProductId?: string | null;
  name: string;
  unit: string;
  description?: string;
  offerPrice: number;
  lastPrice?: number | null;
  mrp?: number | null;
  basePrice?: unknown;
  sellPrice?: number;
  taxRate: number;
  hsnCode?: string | null;
  costVendorName?: string | null;
};

/** Unit for a quote line when the user picks a catalog row — never keep the default Nos over catalog Pcs. */
export function catalogPickUnit(catalogUnit?: string | null): string {
  return normalizeQuoteUnit(catalogUnit);
}

export function catalogPickCostPrice(product: { basePrice?: unknown }): number | null {
  const cost = catalogBaseCost(product);
  return cost > 0 ? cost : null;
}

export function catalogPickUnitPrice(product: CatalogPickProduct): number {
  const fromHit =
    (product.sellPrice && product.sellPrice > 0
      ? product.sellPrice
      : product.lastPrice && product.lastPrice > 0
        ? product.lastPrice
        : product.mrp && product.mrp > 0
          ? product.mrp
          : product.offerPrice) || 0;
  if (fromHit > 0) return fromHit;
  return catalogSellPrice(product);
}

export function buildCatalogPickLinePatch(
  product: CatalogPickProduct,
  current?: { description?: string; aliasName?: string }
) {
  const clientName = current?.aliasName?.trim() || "";
  const costPrice = catalogPickCostPrice(product);
  return {
    productId: product.id,
    catalogName: product.name,
    catalogCode: product.code || "",
    catalogSourceId: product.sourceProductId ?? null,
    description: product.description || current?.description || "",
    aliasName: clientName || product.name,
    unit: catalogPickUnit(product.unit),
    unitPrice: catalogPickUnitPrice(product),
    taxRate: product.taxRate,
    hsnCode: product.hsnCode || "",
    catalogLastPrice: product.lastPrice ?? null,
    catalogOfferPrice: product.offerPrice ?? null,
    catalogMrp: productCatalogMrpValue(product.mrp, {
      rejectIfEqualsCost: costPrice,
    }),
    costPrice,
    costVendorName: product.costVendorName?.trim() || "",
  };
}