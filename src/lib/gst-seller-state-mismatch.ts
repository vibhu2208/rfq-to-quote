import { getStateCode, getStateName, normalizeState } from "@/lib/accounting/states";

export type SellerGstinStateMismatch = {
  gstinStateCode: string;
  gstinStateName: string;
  configuredSellerState: string;
  configuredStateCode: string | null;
};

/**
 * UI-only check: seller GSTIN prefix vs configured SELLER_STATE env value.
 * Returns null when GSTIN prefix is unknown, seller state is unset, or they align.
 */
export function sellerGstinStateMismatch(
  companyGstin: string | null | undefined,
  sellerState: string | null | undefined
): SellerGstinStateMismatch | null {
  const gstin = String(companyGstin ?? "").trim().toUpperCase();
  if (gstin.length < 2 || !/^\d{2}/.test(gstin)) return null;

  const gstinStateCode = gstin.slice(0, 2);
  const gstinStateName = getStateName(gstinStateCode);
  if (!gstinStateName) return null;

  const configuredSellerState = String(sellerState ?? "").trim();
  if (!configuredSellerState) return null;

  const configuredStateCode = getStateCode(configuredSellerState);
  if (configuredStateCode && configuredStateCode === gstinStateCode) {
    return null;
  }
  if (
    !configuredStateCode &&
    normalizeState(configuredSellerState) === normalizeState(gstinStateName)
  ) {
    return null;
  }

  return {
    gstinStateCode,
    gstinStateName,
    configuredSellerState,
    configuredStateCode,
  };
}

export function sellerGstinStateMismatchMessage(
  mismatch: SellerGstinStateMismatch
): string {
  const configuredLabel = mismatch.configuredStateCode
    ? `${mismatch.configuredSellerState} (${mismatch.configuredStateCode})`
    : mismatch.configuredSellerState;
  return (
    `Seller GSTIN state code ${mismatch.gstinStateCode} (${mismatch.gstinStateName}) does not match configured seller state ` +
    `${configuredLabel}. Intra-state supplies use CGST + SGST; inter-state use IGST — tax splits may be wrong until these match.`
  );
}