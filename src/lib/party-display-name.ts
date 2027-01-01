import { isValidGstinFormat } from "@/lib/accounting/gsp";

export function legalNameLooksLikeGstin(name: string): boolean {
  return isValidGstinFormat(name.trim());
}

/** Auto-generated client label before a trade/legal name is captured (e.g. Client C-0003). */
export function isClientCodePlaceholderName(name: string): boolean {
  return /^Client\s+C-/i.test(name.trim());
}

export type PartyClientDisplay = {
  primary: string;
  secondary: string | null;
};

export function partyClientDisplay(input: {
  legalName: string;
  tradeName?: string | null;
  gstinLegalName?: string | null;
  code?: string;
  sourceClientId?: string | null;
  gstin?: string | null;
}): PartyClientDisplay {
  const legal = input.legalName.trim();
  const trade = input.tradeName?.trim() || "";
  const gstLegal = input.gstinLegalName?.trim() || "";
  const clientId = (input.sourceClientId || input.code || "").trim();
  const gstin = input.gstin?.trim() || "";

  if (isClientCodePlaceholderName(legal)) {
    const nameCandidate = [trade, gstLegal].find(
      (value) =>
        value &&
        !isClientCodePlaceholderName(value) &&
        !legalNameLooksLikeGstin(value)
    );
    if (nameCandidate) {
      return { primary: nameCandidate, secondary: legal || gstin || null };
    }
  }

  if (legalNameLooksLikeGstin(legal)) {
    const nameCandidate = [trade, gstLegal].find(
      (value) => value && !legalNameLooksLikeGstin(value)
    );
    const primary =
      nameCandidate ||
      (clientId ? `Client ${clientId}` : gstin || legal || "Unnamed client");
    return { primary, secondary: gstin || legal };
  }

  const primary = legal || trade || (clientId ? `Client ${clientId}` : "Unnamed client");
  const secondary =
    trade && trade !== primary && !legalNameLooksLikeGstin(trade) ? trade : null;
  return { primary, secondary };
}

/** Single-line party label for tables — client name first, GSTIN only as last resort. */
export function partyDisplayName(input: Parameters<typeof partyClientDisplay>[0]): string {
  return partyClientDisplay(input).primary;
}

/** Patch master-data identity fields when ClientName is stored as a GSTIN. */
export function normalizeClientMasterForDisplay(
  data: Record<string, unknown>,
  party: {
    legalName: string;
    tradeName?: string | null;
    gstinLegalName?: string | null;
    code?: string;
    sourceClientId?: string | null;
  }
): Record<string, unknown> {
  const display = partyClientDisplay({
    legalName: party.legalName,
    tradeName: party.tradeName,
    gstinLegalName: party.gstinLegalName,
    code: party.code,
    sourceClientId: party.sourceClientId,
  });
  const out = { ...data };
  const clientName = String(out.ClientName ?? "").trim();
  if (!clientName || legalNameLooksLikeGstin(clientName)) {
    out.ClientName = display.primary;
  }
  const accName = String(out.ClientAccName ?? "").trim();
  if (
    party.tradeName &&
    (!accName || legalNameLooksLikeGstin(accName)) &&
    !legalNameLooksLikeGstin(party.tradeName)
  ) {
    out.ClientAccName = party.tradeName;
  }
  return out;
}