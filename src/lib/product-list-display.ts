/** MRP column — only MRP, never fall back to offer. */
export function productListMrpValue(mrp?: number | null): number | null {
  if (mrp == null || !Number.isFinite(mrp) || mrp <= 0) return null;
  return mrp;
}

/** Offer column — only catalog offer / sell price field. */
export function productListOfferValue(offerPrice?: number | null): number | null {
  if (offerPrice == null || !Number.isFinite(offerPrice) || offerPrice <= 0) return null;
  return offerPrice;
}