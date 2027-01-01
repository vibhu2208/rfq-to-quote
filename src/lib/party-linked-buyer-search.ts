import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizeCompanyName } from "@/lib/client-related";
import { normalizePartySearchQuery } from "@/lib/party-search";
import { prismaIlikeContains, prismaIlikeStartsWith } from "@/lib/prisma-like";

function quoteBuyerSearchOr(q: string): Prisma.QuoteWhereInput[] {
  const clauses: Prisma.QuoteWhereInput[] = [
    { buyerCompany: prismaIlikeContains(q) },
    { buyerName: prismaIlikeContains(q) },
  ];
  if (q.length >= 3) {
    clauses.push(
      { buyerCompany: prismaIlikeStartsWith(q) },
      { buyerName: prismaIlikeStartsWith(q) }
    );
  }
  if (q.length >= 4) {
    clauses.push({ buyerGstin: prismaIlikeStartsWith(q) });
  }
  return clauses;
}

/** Party ids whose linked quotes carry a matching buyer company/name/GSTIN. */
export async function findPartyIdsByLinkedBuyerSearch(
  organisationId: string,
  rawQuery: string
): Promise<string[]> {
  const q = normalizePartySearchQuery(rawQuery);
  if (q.length < 2) return [];

  const quotes = await prisma.quote.findMany({
    where: { OR: quoteBuyerSearchOr(q) },
    select: {
      buyerCompany: true,
      buyerName: true,
      buyerGstin: true,
      rfq: {
        select: {
          partyId: true,
          party: { select: { id: true, organisationId: true } },
        },
      },
    },
    take: 400,
    orderBy: { updatedAt: "desc" },
  });

  const ids = new Set<string>();
  const gstins = new Set<string>();
  const buyerLabels = new Set<string>();

  for (const quote of quotes) {
    const party = quote.rfq?.party;
    if (party?.organisationId === organisationId) {
      ids.add(party.id);
    }
    const gstin = String(quote.buyerGstin || "").trim();
    if (gstin) gstins.add(gstin);
    for (const label of [quote.buyerCompany, quote.buyerName]) {
      const trimmed = String(label || "").trim();
      if (trimmed.length >= 2) buyerLabels.add(trimmed);
    }
  }

  if (gstins.size > 0) {
    const byGstin = await prisma.party.findMany({
      where: {
        organisationId,
        type: { not: "OTHER" },
        gstin: { in: [...gstins], mode: "insensitive" },
      },
      select: { id: true },
    });
    for (const row of byGstin) ids.add(row.id);
  }

  if (buyerLabels.size > 0) {
    const nameOr = [...buyerLabels].flatMap((name) => [
      { legalName: { equals: name, mode: "insensitive" as const } },
      { tradeName: { equals: name, mode: "insensitive" as const } },
      { gstinLegalName: { equals: name, mode: "insensitive" as const } },
    ]);
    const byBuyerLabel = await prisma.party.findMany({
      where: {
        organisationId,
        type: { not: "OTHER" },
        OR: nameOr,
      },
      select: { id: true },
      take: 120,
    });
    for (const row of byBuyerLabel) ids.add(row.id);
  }

  return [...ids];
}

export function pickDistinctBuyerAlias(
  party: { legalName: string; tradeName?: string | null; gstinLegalName?: string | null },
  candidates: Array<string | null | undefined>
): string | null {
  const known = new Set(
    [party.legalName, party.tradeName, party.gstinLegalName]
      .map((value) => normalizeCompanyName(String(value || "")))
      .filter(Boolean)
  );
  const seen = new Set<string>();
  for (const raw of candidates) {
    const trimmed = String(raw || "").trim();
    if (trimmed.length < 4) continue;
    const key = normalizeCompanyName(trimmed);
    if (!key || known.has(key) || seen.has(key)) continue;
    seen.add(key);
    return trimmed;
  }
  return null;
}

/** Latest buyer company/name on linked quotes when it differs from the party master. */
export async function loadPartyBuyerAliases(
  organisationId: string,
  parties: Array<{
    id: string;
    legalName: string;
    tradeName: string | null;
    gstinLegalName?: string | null;
    gstin: string | null;
  }>
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (parties.length === 0) return out;

  const partyById = new Map(parties.map((party) => [party.id, party]));
  const ids = parties.map((party) => party.id);
  const gstins = [
    ...new Set(
      parties.map((party) => String(party.gstin || "").trim()).filter(Boolean)
    ),
  ];

  const quotes = await prisma.quote.findMany({
    where: {
      OR: [
        { rfq: { is: { partyId: { in: ids } } } },
        ...(gstins.length > 0
          ? [{ buyerGstin: { in: gstins, mode: "insensitive" as const } }]
          : []),
      ],
    },
    select: {
      buyerCompany: true,
      buyerName: true,
      buyerGstin: true,
      updatedAt: true,
      rfq: { select: { partyId: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: 500,
  });

  const candidatesByParty = new Map<string, string[]>();
  for (const quote of quotes) {
    const partyId =
      quote.rfq?.partyId ||
      parties.find(
        (party) =>
          party.gstin &&
          quote.buyerGstin &&
          normalizeCompanyName(party.gstin) ===
            normalizeCompanyName(quote.buyerGstin)
      )?.id;
    if (!partyId || !partyById.has(partyId)) continue;
    const list = candidatesByParty.get(partyId) || [];
    list.push(quote.buyerCompany, quote.buyerName);
    candidatesByParty.set(partyId, list);
  }

  for (const party of parties) {
    const alias = pickDistinctBuyerAlias(
      party,
      candidatesByParty.get(party.id) || []
    );
    if (alias) out.set(party.id, alias);
  }

  return out;
}