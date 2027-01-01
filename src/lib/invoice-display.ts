import {
  isClientCodePlaceholderName,
  legalNameLooksLikeGstin,
  partyDisplayName,
} from "@/lib/party-display-name";

export type InvoicePartyLike = {
  legalName: string;
  tradeName?: string | null;
  gstinLegalName?: string | null;
  code?: string;
  sourceClientId?: string | null;
  gstin?: string | null;
};

export type InvoiceQuoteBuyerLike = {
  buyerName?: string | null;
  buyerCompany?: string | null;
} | null | undefined;

/** Client label on invoice list/detail — never prefer GSTIN when quote or party has a real name. */
export function invoicePartyDisplayName(
  party: InvoicePartyLike,
  quote?: InvoiceQuoteBuyerLike
): string {
  const legal = party.legalName.trim();
  if (legalNameLooksLikeGstin(legal) || isClientCodePlaceholderName(legal)) {
    const buyerCompany = quote?.buyerCompany?.trim() || "";
    const buyerName = quote?.buyerName?.trim() || "";
    for (const candidate of [
      party.tradeName,
      party.gstinLegalName,
      buyerCompany,
      buyerName,
    ]) {
      const value = (candidate || "").trim();
      if (value && !legalNameLooksLikeGstin(value)) {
        return value;
      }
    }
    const clientId = (party.sourceClientId || party.code || "").trim();
    if (clientId) {
      return `Client ${clientId}`;
    }
    return (party.gstin || legal).trim();
  }

  return partyDisplayName(party);
}

/** HSN on document lines: persisted value first, then catalog product. */
export function resolveInvoiceLineHsn(input: {
  hsnCode?: string | null;
  product?: { hsnCode?: string | null } | null;
}): string | null {
  const onLine = (input.hsnCode || "").trim();
  if (onLine) return onLine;
  const onProduct = (input.product?.hsnCode || "").trim();
  return onProduct || null;
}

export async function enrichAccountingLinesWithProductHsn<
  T extends { productId: string | null; hsnCode: string | null },
>(lines: T[], loadProducts: (ids: string[]) => Promise<Array<{ id: string; hsnCode: string | null }>>): Promise<T[]> {
  const missingIds = [
    ...new Set(
      lines
        .filter((l) => !l.hsnCode?.trim() && l.productId)
        .map((l) => l.productId as string)
    ),
  ];
  if (missingIds.length === 0) {
    return lines;
  }
  const products = await loadProducts(missingIds);
  const byId = new Map(products.map((p) => [p.id, p.hsnCode]));
  return lines.map((line) => {
    const hsn = line.hsnCode?.trim() || (line.productId ? byId.get(line.productId)?.trim() : "") || "";
    return { ...line, hsnCode: hsn || null };
  });
}