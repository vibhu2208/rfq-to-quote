import { hasValidGstinChecksum, isValidGstinFormat } from "@/lib/accounting/gsp";
import {
  getStateCode,
  getStateNameFromGstin,
  normalizeState,
} from "@/lib/accounting/states";

function normalizeGstin(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, "").toUpperCase();
}

/** Non-empty GSTIN must match the standard 15-character format. */
/** Hide “Fetch stays off…” once GSTIN is 15 chars or another GSTIN line is shown. */
export function buyerGstinFetchLengthHintVisible(options: {
  trimmedLength: number;
  hasGstinMessage: boolean;
  hasFormatError: boolean;
}): boolean {
  if (options.hasGstinMessage || options.hasFormatError) return false;
  return options.trimmedLength !== 15;
}

export function buyerGstinFormatError(
  gstin: string | null | undefined
): string | null {
  const raw = normalizeGstin(gstin);
  if (!raw) return null;
  if (!isValidGstinFormat(raw)) {
    return "Enter a valid 15-character GSTIN (state code + PAN + entity + check digit)";
  }
  if (!hasValidGstinChecksum(raw)) {
    return "GSTIN check digit is invalid";
  }
  return null;
}

export type BuyerGstinStateMismatch = {
  gstinState: string;
  buyerState: string;
};

/** When GSTIN's state code does not match the selected buyer state. */
export function buyerGstinStateMismatch(
  buyerGstin: string | null | undefined,
  buyerState: string | null | undefined
): BuyerGstinStateMismatch | null {
  const gstin = normalizeGstin(buyerGstin);
  if (!isValidGstinFormat(gstin)) return null;
  const gstinState = getStateNameFromGstin(gstin);
  if (!gstinState) return null;
  const selected = (buyerState ?? "").trim();
  if (!selected) return null;
  const gstinCode = gstin.slice(0, 2);
  const selectedCode = getStateCode(selected);
  if (selectedCode && selectedCode === gstinCode) return null;
  if (normalizeState(selected) === normalizeState(gstinState)) return null;
  return { gstinState, buyerState: selected };
}

/** Buyer state name implied by a valid GSTIN prefix, when known. */
export function buyerStateFromGstin(
  buyerGstin: string | null | undefined
): string | null {
  return getStateNameFromGstin(normalizeGstin(buyerGstin));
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