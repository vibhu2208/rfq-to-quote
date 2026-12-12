/** MRP column — only MRP, never fall back to offer. */
export function productListMrpValue(mrp?: number | null): number | null {
  if (mrp == null || !Number.isFinite(mrp) || mrp <= 0) return null;
  return mrp;
}

/**
 * Catalog MRP for quote editor / price stack — explicit Product.mrp only.
 * Never infer from cost, basePrice, offer, lastPrice, or masterData Cost.
 */
export function productCatalogMrpValue(
  mrp?: unknown,
  opts?: { rejectIfEqualsCost?: number | null }
): number | null {
  const value = productListMrpValue(
    typeof mrp === "number"
      ? mrp
      : mrp == null
        ? null
        : Number.isFinite(Number(mrp))
          ? Number(mrp)
          : null
  );
  if (value == null) return null;
  const cost = opts?.rejectIfEqualsCost;
  if (cost != null && cost > 0 && Math.abs(value - cost) < 0.000_1) return null;
  return value;
}

/** Offer column — only catalog offer / sell price field. */
export function productListOfferValue(offerPrice?: number | null): number | null {
  if (offerPrice == null || !Number.isFinite(offerPrice) || offerPrice <= 0) return null;
  return offerPrice;
}