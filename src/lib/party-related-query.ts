import type { Prisma } from "@prisma/client";
import { clientMatchNames, type ClientIdentity } from "@/lib/client-related";

export type PartyForRelatedWork = ClientIdentity & {
  tradeName?: string | null;
  gstinLegalName?: string | null;
  email?: string | null;
};

/** Company / display names used for buyer and lead matching. */
export function partyMatchNames(party: PartyForRelatedWork): string[] {
  return clientMatchNames(party);
}

export function buildPartyLeadWhere(party: PartyForRelatedWork): Prisma.RfqWhereInput {
  const names = partyMatchNames(party);
  const leadOr: Prisma.RfqWhereInput[] = [{ partyId: party.id }];
  for (const name of names) {
    leadOr.push({ customerCompany: { equals: name, mode: "insensitive" } });
  }
  if (party.email) {
    leadOr.push({ customerEmail: { equals: party.email, mode: "insensitive" } });
  }
  return { OR: leadOr };
}

function buyerCompanyBlankOrEqualsName(name: string): Prisma.QuoteWhereInput {
  return {
    OR: [
      { buyerCompany: { equals: "", mode: "insensitive" } },
      { buyerCompany: { equals: name, mode: "insensitive" } },
    ],
  };
}

export function buildPartyQuoteWhere(party: PartyForRelatedWork): Prisma.QuoteWhereInput {
  const names = partyMatchNames(party);
  const leadWhere = buildPartyLeadWhere(party);
  const quoteOr: Prisma.QuoteWhereInput[] = [{ rfq: { is: leadWhere } }];
  for (const name of names) {
    quoteOr.push({ buyerCompany: { equals: name, mode: "insensitive" } });
    quoteOr.push({
      AND: [
        { buyerName: { equals: name, mode: "insensitive" } },
        buyerCompanyBlankOrEqualsName(name),
      ],
    });
  }
  if (party.gstin) {
    quoteOr.push({ buyerGstin: { equals: party.gstin, mode: "insensitive" } });
  }
  if (party.email) {
    quoteOr.push({ buyerEmail: { equals: party.email, mode: "insensitive" } });
  }
  return { OR: quoteOr };
}