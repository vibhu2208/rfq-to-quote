/** True when both GSTINs are non-empty and match (trimmed, case-insensitive). */
export function isBuyerGstinSameAsSeller(
  buyerGstin: string | null | undefined,
  sellerGstin: string | null | undefined
): boolean {
  const buyer = (buyerGstin ?? "").trim().toUpperCase();
  const seller = (sellerGstin ?? "").trim().toUpperCase();
  if (!buyer || !seller) return false;
  return buyer === seller;
}

export const BUYER_GSTIN_MATCHES_SELLER_MESSAGE =
  "Buyer GSTIN matches your own Seller GSTIN — verify client GSTIN";