function normalizeGstin(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, "").toUpperCase();
}

/** True when both GSTINs are non-empty and match (trimmed, case-insensitive). */
export function isBuyerGstinSameAsSeller(
  buyerGstin: string | null | undefined,
  sellerGstin: string | null | undefined
): boolean {
  const buyer = normalizeGstin(buyerGstin);
  const seller = normalizeGstin(sellerGstin);
  if (!buyer || !seller) return false;
  return buyer === seller;
}

export const BUYER_GSTIN_MATCHES_SELLER_MESSAGE =
  "Buyer GSTIN matches Seller GSTIN — verify client GSTIN";