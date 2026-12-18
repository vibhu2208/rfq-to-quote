import { decimalToNumber } from "@/lib/decimal-to-number";

/** Catalog purchase / base cost only — not used as a sell fallback. */
export function catalogBaseCost(product: { basePrice?: unknown }): number {
  const base = decimalToNumber(product.basePrice);
  return base > 0 ? base : 0;
}

export function catalogSellPrice(product: {
  lastPrice?: unknown;
  offerPrice?: unknown;
  mrp?: unknown;
  basePrice?: unknown;
}): number {
  const last = decimalToNumber(product.lastPrice);
  if (last > 0) return last;
  const offer = decimalToNumber(product.offerPrice);
  if (offer > 0) return offer;
  const mrp = decimalToNumber(product.mrp);
  if (mrp > 0) return mrp;
  const base = decimalToNumber(product.basePrice);
  return base > 0 ? base : 0;
}

/** Prefer a real quoted/vendor price; otherwise use catalog last → offer → MRP → cost. */
export function resolveQuoteUnitPrice(
  override: number | undefined | null,
  product: {
    lastPrice?: unknown;
    offerPrice?: unknown;
    mrp?: unknown;
    basePrice?: unknown;
  }
): number {
  if (override != null && Number.isFinite(override) && override > 0) return override;
  return catalogSellPrice(product);
}
