import { isValidGstinFormat } from "@/lib/accounting/gsp";

export function legalNameLooksLikeGstin(name: string): boolean {
  return isValidGstinFormat(name.trim());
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
}): PartyClientDisplay {
  const legal = input.legalName.trim();
  const trade = input.tradeName?.trim() || "";
  const gstLegal = input.gstinLegalName?.trim() || "";
  const clientId = (input.sourceClientId || input.code || "").trim();

  if (legalNameLooksLikeGstin(legal)) {
    const nameCandidate = [trade, gstLegal].find(
      (value) => value && !legalNameLooksLikeGstin(value)
    );
    const primary = nameCandidate || (clientId ? `Client ${clientId}` : "Unnamed client");
    return { primary, secondary: legal };
  }

  const primary = legal || trade || (clientId ? `Client ${clientId}` : "Unnamed client");
  const secondary =
    trade && trade !== primary && !legalNameLooksLikeGstin(trade) ? trade : null;
  return { primary, secondary };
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