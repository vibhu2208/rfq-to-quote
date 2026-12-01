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