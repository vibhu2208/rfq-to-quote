import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findPartyForScope, notFoundJson } from "@/lib/access/guards";
import {
  mergePartyScopeWhere,
  partyScopeIdWhere,
} from "@/lib/access/party-scope-ids";
import { requireUserId } from "@/lib/api/session-user";
import { getDefaultOrgContext, getDefaultOrganisationId } from "@/lib/accounting/context";
import { verifyAndStorePartyGstin } from "@/lib/accounting/gstin";
import { getStateCode } from "@/lib/accounting/states";
import { isAccountingError } from "@/lib/accounting/errors";
import {
  extractNormalizedPhoneSearchDigits,
  normalizePartySearchQuery,
  rankPartiesByQuery,
} from "@/lib/party-search";
import {
  partyContactOrderBy,
  partyContactSelect,
  serializePartyContacts,
  upsertPrimaryContactFromFields,
  type PartyContactRecord,
} from "@/lib/party-contacts";
import { formToPartyPayload } from "@/lib/client-onboard";
import { clientOnboardServerReject } from "@/lib/client-form-validation";
import {
  applyPartyOnboardPayload,
  createPartyFromOnboard,
  loadOnboardedParty,
} from "@/lib/client-onboard-save";
import { withServerTiming } from "@/lib/server-timing";
import { clampOneBasedListPage } from "@/lib/products-list-url";
import { prismaIlikeContains, prismaIlikeStartsWith } from "@/lib/prisma-like";
import {
  findPartyIdsByLinkedBuyerSearch,
  loadPartyBuyerAliases,
} from "@/lib/party-linked-buyer-search";
import { findPartyPrimarySearchIds } from "@/lib/party-list-search";
import { paginatedPartiesListJson } from "@/lib/parties-list-response";

async function findPartyIdsByNormalizedPhoneDigits(
  organisationId: string,
  phoneDigits: string
): Promise<string[]> {
  const pattern = `%${phoneDigits}%`;
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT DISTINCT p."id"
    FROM "Party" p
    LEFT JOIN "PartyContact" c ON c."partyId" = p."id"
    WHERE p."organisationId" = ${organisationId}
      AND p."type" <> 'OTHER'::"PartyType"
      AND (
        regexp_replace(coalesce(p."phone", ''), '[^0-9]', '', 'g') LIKE ${pattern}
        OR regexp_replace(coalesce(p."phone2", ''), '[^0-9]', '', 'g') LIKE ${pattern}
        OR regexp_replace(coalesce(c."phone", ''), '[^0-9]', '', 'g') LIKE ${pattern}
      )
  `;
  return rows.map((row) => row.id);
}

function appendPhoneMatchToOr(
  clauses: Prisma.PartyWhereInput[],
  phoneMatchIds: string[]
): Prisma.PartyWhereInput[] {
  if (phoneMatchIds.length === 0) return clauses;
  return [...clauses, { id: { in: phoneMatchIds } }];
}

function appendLinkedBuyerMatchToOr(
  clauses: Prisma.PartyWhereInput[],
  linkedBuyerIds: string[]
): Prisma.PartyWhereInput[] {
  if (linkedBuyerIds.length === 0) return clauses;
  return [...clauses, { id: { in: linkedBuyerIds } }];
}

function serializePartyListItem(
  party: {
    id: string;
    code: string;
    type: string;
    legalName: string;
    tradeName: string | null;
    gstin: string | null;
    pan?: string | null;
    email: string | null;
    phone: string | null;
    phone2?: string | null;
    website?: string | null;
    placeOfSupplyCode: string | null;
    gstinVerifiedAt: Date | null;
    gstinLegalName?: string | null;
    gstinStatus: string | null;
    clientTypeName?: string | null;
    sourceClientId?: string | null;
    ledgerGroup?: string | null;
    managedByName?: string | null;
    active: boolean;
    addresses: Array<{
      id: string;
      type: string;
      isDefault: boolean;
      addressLine1: string;
      addressLine2: string | null;
      city: string;
      district: string | null;
      state: string;
      stateCode: string;
      postalCode: string;
    }>;
    contacts?: PartyContactRecord[];
  },
  buyerDisplayAlias?: string | null
) {
  const billing =
    party.addresses.find((a) => a.type === "BILLING" && a.isDefault) ||
    party.addresses.find((a) => a.type === "BILLING") ||
    party.addresses[0] ||
    null;
  return {
    id: party.id,
    code: party.code,
    type: party.type,
    legalName: party.legalName,
    tradeName: party.tradeName,
    gstin: party.gstin,
    pan: party.pan ?? null,
    email: party.email,
    phone: party.phone,
    phone2: party.phone2 ?? null,
    website: party.website ?? null,
    placeOfSupplyCode: party.placeOfSupplyCode,
    gstinVerifiedAt: party.gstinVerifiedAt,
    gstinLegalName: party.gstinLegalName ?? null,
    gstinStatus: party.gstinStatus,
    clientTypeName: party.clientTypeName ?? null,
    sourceClientId: party.sourceClientId ?? null,
    ledgerGroup: party.ledgerGroup ?? null,
    managedByName: party.managedByName ?? null,
    active: party.active,
    billingAddress: billing
      ? {
          id: billing.id,
          addressLine1: billing.addressLine1,
          addressLine2: billing.addressLine2,
          city: billing.city,
          district: billing.district,
          state: billing.state,
          stateCode: billing.stateCode,
          postalCode: billing.postalCode,
        }
      : null,
    contacts: serializePartyContacts(party.contacts),
    buyerDisplayAlias: buyerDisplayAlias ?? null,
  };
}

function serializeParty(
  party: {
    id: string;
    code: string;
    type: string;
    legalName: string;
    tradeName: string | null;
    gstin: string | null;
    pan?: string | null;
    email: string | null;
    phone: string | null;
    phone2?: string | null;
    website?: string | null;
    placeOfSupplyCode: string | null;
    gstinVerifiedAt: Date | null;
    gstinLegalName?: string | null;
    gstinStatus: string | null;
    clientTypeName?: string | null;
    sourceClientId?: string | null;
    ledgerGroup?: string | null;
    managedByName?: string | null;
    active: boolean;
    createdAt: Date;
    updatedAt: Date;
    addresses: Array<{
      id: string;
      type: string;
      isDefault: boolean;
      addressLine1: string;
      addressLine2: string | null;
      city: string;
      district: string | null;
      state: string;
      stateCode: string;
      postalCode: string;
    }>;
    contacts?: PartyContactRecord[];
  } | null
) {
  if (!party) return null;
  const billing =
    party.addresses.find((a) => a.type === "BILLING" && a.isDefault) ||
    party.addresses.find((a) => a.type === "BILLING") ||
    party.addresses[0] ||
    null;
  return {
    id: party.id,
    code: party.code,
    type: party.type,
    legalName: party.legalName,
    tradeName: party.tradeName,
    gstin: party.gstin,
    pan: party.pan ?? null,
    email: party.email,
    phone: party.phone,
    phone2: party.phone2 ?? null,
    website: party.website ?? null,
    placeOfSupplyCode: party.placeOfSupplyCode,
    gstinVerifiedAt: party.gstinVerifiedAt,
    gstinLegalName: party.gstinLegalName ?? null,
    gstinStatus: party.gstinStatus,
    clientTypeName: party.clientTypeName ?? null,
    sourceClientId: party.sourceClientId ?? null,
    ledgerGroup: party.ledgerGroup ?? null,
    managedByName: party.managedByName ?? null,
    active: party.active,
    createdAt: party.createdAt,
    updatedAt: party.updatedAt,
    billingAddress: billing
      ? {
          id: billing.id,
          addressLine1: billing.addressLine1,
          addressLine2: billing.addressLine2,
          city: billing.city,
          district: billing.district,
          state: billing.state,
          stateCode: billing.stateCode,
          postalCode: billing.postalCode,
        }
      : null,
    addresses: party.addresses,
    contacts: serializePartyContacts(party.contacts),
  };
}

export async function GET(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const t0 = performance.now();
  const organisationId = await getDefaultOrganisationId();
  const partyScopeFilter = await partyScopeIdWhere(
    prisma,
    scope,
    organisationId
  );
  const withPartyScope = (base: Prisma.PartyWhereInput) =>
    mergePartyScopeWhere(base, partyScopeFilter);

  const url = new URL(req.url);
  const q = normalizePartySearchQuery(url.searchParams.get("q") || "");
  const activeParam = url.searchParams.get("active");
  const takeParam = url.searchParams.get("take");
  const take = takeParam
    ? Math.min(Math.max(Number(takeParam) || 12, 1), 5000)
    : 5000;

  const autocomplete = Boolean(takeParam) && take <= 50;

  if (autocomplete) {
    const phoneDigits = extractNormalizedPhoneSearchDigits(q);
    const [phoneMatchIds, linkedBuyerIds] = await Promise.all([
      q && phoneDigits
        ? findPartyIdsByNormalizedPhoneDigits(organisationId, phoneDigits)
        : Promise.resolve([] as string[]),
      q
        ? findPartyIdsByLinkedBuyerSearch(organisationId, q)
        : Promise.resolve([] as string[]),
    ]);
    const parties = await prisma.party.findMany({
      where: withPartyScope({
        organisationId,
        type: { not: "OTHER" },
        ...(activeParam === "true"
          ? { active: true }
          : activeParam === "false"
            ? { active: false }
            : {}),
        ...(q
          ? {
              OR: appendLinkedBuyerMatchToOr(
                appendPhoneMatchToOr(
                  [
                    { legalName: prismaIlikeStartsWith(q) },
                    { tradeName: prismaIlikeStartsWith(q) },
                    { gstinLegalName: prismaIlikeStartsWith(q) },
                    { code: prismaIlikeStartsWith(q) },
                    { gstin: prismaIlikeStartsWith(q) },
                    { sourceClientId: prismaIlikeStartsWith(q) },
                    { managedByName: prismaIlikeContains(q) },
                    { email: prismaIlikeContains(q) },
                    { phone: prismaIlikeContains(q) },
                    {
                      contacts: {
                        some: {
                          OR: [
                            { name: prismaIlikeContains(q) },
                            { email: prismaIlikeContains(q) },
                            { phone: prismaIlikeContains(q) },
                          ],
                        },
                      },
                    },
                  ],
                  phoneMatchIds
                ),
                linkedBuyerIds
              ),
            }
          : {}),
      }),
      select: {
        id: true,
        code: true,
        type: true,
        legalName: true,
        tradeName: true,
        gstin: true,
        email: true,
        phone: true,
        managedByName: true,
        clientTypeName: true,
        sourceClientId: true,
        contacts: {
          select: partyContactSelect,
          orderBy: partyContactOrderBy,
        },
      },
      orderBy: { legalName: "asc" },
      take,
    });
    const ranked = q ? rankPartiesByQuery(parties, q) : parties;
    const aliases = await loadPartyBuyerAliases(organisationId, ranked);
    return NextResponse.json(
      ranked.map((p) => ({
        ...p,
        billingAddress: null,
        buyerDisplayAlias: aliases.get(p.id) ?? null,
      }))
    );
  }

  const phoneDigits = extractNormalizedPhoneSearchDigits(q);
  const pageParam = url.searchParams.get("page");
  const pageSizeParam = url.searchParams.get("pageSize");
  const typeParam = url.searchParams.get("type")?.trim() || "";
  const gstParam = url.searchParams.get("gst")?.trim() || "";
  const vendorParam = url.searchParams.get("vendor")?.trim() || "";
  const includeTypes =
    url.searchParams.get("includeTypes") === "1" ||
    url.searchParams.get("types") === "1";
  const [phoneMatchIds, linkedBuyerIds, primarySearchIds, typeRow] = await Promise.all([
    q && phoneDigits
      ? findPartyIdsByNormalizedPhoneDigits(organisationId, phoneDigits)
      : Promise.resolve([] as string[]),
    q
      ? findPartyIdsByLinkedBuyerSearch(organisationId, q)
      : Promise.resolve([] as string[]),
    q ? findPartyPrimarySearchIds(organisationId, q) : Promise.resolve([] as string[]),
    typeParam
      ? prisma.party.findFirst({
          where: withPartyScope({
            organisationId,
            type: { not: "OTHER" as const },
            clientTypeName: typeParam,
          }),
          select: { id: true },
        })
      : Promise.resolve(null),
  ]);
  const paginated = Boolean(pageParam) || Boolean(pageSizeParam);
  const pageSize = paginated
    ? Math.min(Math.max(Number(pageSizeParam) || 50, 1), 100)
    : Math.min(take, 5000);
  const requestedPage = paginated ? Math.max(Number(pageParam) || 1, 1) : 1;

  const baseWhere = {
    organisationId,
    type: { not: "OTHER" as const },
    ...(activeParam === "true"
      ? { active: true }
      : activeParam === "false"
        ? { active: false }
        : {}),
  };

  const primaryIdSet = new Set(primarySearchIds);
  for (const id of phoneMatchIds) primaryIdSet.add(id);
  for (const id of linkedBuyerIds) primaryIdSet.add(id);
  const matchedIds = [...primaryIdSet];

  const listFilterOr: Prisma.PartyWhereInput[] = [];
  if (matchedIds.length > 0) {
    listFilterOr.push({ id: { in: matchedIds } });
  } else if (q) {
    listFilterOr.push(
      { legalName: prismaIlikeStartsWith(q) },
      { tradeName: prismaIlikeStartsWith(q) },
      { gstinLegalName: prismaIlikeStartsWith(q) },
      { code: prismaIlikeStartsWith(q) },
      { gstin: prismaIlikeStartsWith(q) },
      { sourceClientId: prismaIlikeStartsWith(q) }
    );
  }
  if (q.length >= 3) {
    listFilterOr.push(
      { email: prismaIlikeContains(q) },
      { phone: prismaIlikeContains(q) },
      { clientTypeName: prismaIlikeContains(q) },
      {
        contacts: {
          some: {
            OR: [
              { name: prismaIlikeContains(q) },
              { email: prismaIlikeContains(q) },
              { phone: prismaIlikeContains(q) },
            ],
          },
        },
      }
    );
  }
  const listFilter = q ? { OR: listFilterOr } : {};

  const extraFilters: Prisma.PartyWhereInput[] = [];
  if (q && "OR" in listFilter) extraFilters.push({ OR: listFilter.OR });
  const appliedTypeParam = typeRow && typeParam ? typeParam : "";
  if (appliedTypeParam) extraFilters.push({ clientTypeName: appliedTypeParam });
  if (gstParam === "yes") {
    extraFilters.push({ gstin: { not: null } }, { NOT: { gstin: "" } });
  }
  if (gstParam === "no") {
    extraFilters.push({ OR: [{ gstin: null }, { gstin: "" }] });
  }
  if (vendorParam === "1") extraFilters.push({ isVendor: true });
  const where = withPartyScope(
    extraFilters.length > 0 ? { ...baseWhere, AND: extraFilters } : baseWhere
  );
  const listSelect = {
    id: true,
    code: true,
    type: true,
    legalName: true,
    tradeName: true,
    gstin: true,
    email: true,
    phone: true,
    placeOfSupplyCode: true,
    gstinVerifiedAt: true,
    gstinLegalName: true,
    gstinStatus: true,
    clientTypeName: true,
    sourceClientId: true,
    ledgerGroup: true,
    managedByName: true,
    active: true,
    addresses: {
      where: { type: "BILLING" as const },
      orderBy: { isDefault: "desc" as const },
      take: 1,
      select: {
        id: true,
        type: true,
        isDefault: true,
        addressLine1: true,
        addressLine2: true,
        city: true,
        district: true,
        state: true,
        stateCode: true,
        postalCode: true,
      },
    },
    contacts: {
      select: partyContactSelect,
      orderBy: partyContactOrderBy,
      take: 3,
    },
  };

  let page = requestedPage;
  let skip = 0;
  let total = 0;
  let typeRows: Array<{ clientTypeName: string | null }> = [];
  if (paginated) {
    const [totalCount, groupedTypes] = await Promise.all([
      prisma.party.count({ where }),
      includeTypes
        ? prisma.party.groupBy({
            by: ["clientTypeName"],
            where: withPartyScope({
              organisationId,
              type: { not: "OTHER" as const },
              clientTypeName: { not: null },
            }),
            orderBy: { clientTypeName: "asc" },
          })
        : Promise.resolve([] as Array<{ clientTypeName: string | null }>),
    ]);
    total = totalCount;
    typeRows = groupedTypes;
    page = clampOneBasedListPage(requestedPage, total, pageSize);
    skip = (page - 1) * pageSize;
  }

  const parties = await prisma.party.findMany({
    where,
    select: listSelect,
    orderBy:
      activeParam === "true" || activeParam === "false"
        ? [{ legalName: "asc" }]
        : [{ active: "desc" }, { legalName: "asc" }],
    skip: paginated ? skip : 0,
    take: pageSize,
  });

  const buyerAliases =
    q || linkedBuyerIds.length > 0
      ? await loadPartyBuyerAliases(organisationId, parties)
      : new Map<string, string>();
  const items = parties.map((party) =>
    serializePartyListItem(party, buyerAliases.get(party.id) ?? null)
  );
  if (paginated) {
    return withServerTiming(
      paginatedPartiesListJson({
        includeTypes,
        items,
        total,
        page,
        pageSize,
        typeRows,
      }),
      { total: performance.now() - t0, queries: 3 }
    );
  }

  const ranked = q ? rankPartiesByQuery(parties, q) : parties;
  const rankedAliases =
    q || linkedBuyerIds.length > 0
      ? await loadPartyBuyerAliases(organisationId, ranked)
      : new Map<string, string>();
  return NextResponse.json(
    ranked.map((party) =>
      serializePartyListItem(party, rankedAliases.get(party.id) ?? null)
    )
  );
}

const onboardSchema = z.object({
  gstin: z.string().length(15),
  contactName: z.string().optional(),
  designation: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  /** If false, only fetch portal details without saving. Default true. */
  save: z.boolean().optional().default(true),
});

const createManualSchema = z.object({
  legalName: z.string().min(1),
  tradeName: z.string().optional(),
  gstin: z.string().length(15).optional().or(z.literal("")),
  contactName: z.string().optional(),
  designation: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  placeOfSupplyCode: z.string().optional(),
  addressLine1: z.string().optional(),
  addressLine2: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  stateCode: z.string().optional(),
  postalCode: z.string().optional(),
  verifyGstin: z.boolean().optional().default(false),
});

const onboardContactSchema = z.object({
  name: z.string().optional().default(""),
  designation: z.string().optional().default(""),
  email: z.string().optional().default(""),
  phone: z.string().optional().default(""),
  isPrimary: z.boolean().optional().default(false),
});

const onboardFullSchema = z.object({
  verifyGstin: z.boolean().optional().default(true),
  contactName: z.string().optional().default(""),
  designation: z.string().optional().default(""),
  contacts: z.array(onboardContactSchema).optional().default([]),
  fields: z.record(z.string(), z.union([z.string(), z.boolean(), z.number(), z.null()])).default({}),
});

async function rejectOutOfScopeGstinParty(
  gstin: string,
  scope: NonNullable<Awaited<ReturnType<typeof getAccessScope>>>
) {
  const organisationId = await getDefaultOrganisationId();
  const existing = await prisma.party.findFirst({
    where: { organisationId, gstin: gstin.toUpperCase() },
    select: { id: true },
  });
  if (!existing) return null;
  if (await findPartyForScope(existing.id, scope)) return null;
  return notFoundJson();
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const { userId, error: userError } = requireUserId(session);
  if (userError) return userError;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const mode =
    body?.mode === "manual" ? "manual" : body?.mode === "full" ? "full" : "gstin";

  try {
    if (mode === "full") {
      const parsed = onboardFullSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
      }
      const fields: Record<string, string> = {};
      for (const [key, value] of Object.entries(parsed.data.fields)) {
        if (typeof value === "boolean") fields[key] = value ? "Yes" : "";
        else if (value == null) fields[key] = "";
        else fields[key] = String(value);
      }
      const contacts =
        parsed.data.contacts.length > 0
          ? parsed.data.contacts
          : [
              {
                name: parsed.data.contactName,
                designation: parsed.data.designation,
                email: "",
                phone: "",
                isPrimary: true,
              },
            ];
      const onboardReject = clientOnboardServerReject(fields, contacts);
      if (onboardReject) {
        return NextResponse.json(
          { error: onboardReject.error, fieldErrors: onboardReject.fieldErrors },
          { status: 400 }
        );
      }
      const payload = formToPartyPayload({
        fields,
        contacts,
      });
      if (!payload.legalName) {
        return NextResponse.json({ error: "Enter the client name" }, { status: 400 });
      }
      if (payload.sourceClientId) {
        const clash = await prisma.party.findFirst({
          where: { sourceClientId: payload.sourceClientId },
          select: { id: true },
        });
        if (clash) {
          return NextResponse.json(
            { error: "That client ID is already in use" },
            { status: 409 }
          );
        }
      }

      let partyId: string | undefined;
      const gstin = payload.gstin?.toUpperCase() || "";
      if (gstin.length === 15) {
        const blocked = await rejectOutOfScopeGstinParty(gstin, scope);
        if (blocked) return blocked;
      }
      if (parsed.data.verifyGstin && gstin.length === 15) {
        const result = await verifyAndStorePartyGstin({
          gstin,
          createPartyIfMissing: true,
          legalNameHint: payload.legalName,
          email: payload.email || undefined,
          phone: payload.phone || undefined,
          userId,
        });
        if (!result.verification.valid) {
          return NextResponse.json(
            {
              error: result.verification.message || "Invalid GSTIN",
              verification: result.verification,
            },
            { status: 400 }
          );
        }
        partyId = result.partyId;
      }

      if (!partyId) {
        partyId = await createPartyFromOnboard(payload, userId);
      } else {
        await applyPartyOnboardPayload(partyId, payload);
      }

      const saved = await loadOnboardedParty(partyId);
      return NextResponse.json({ party: serializeParty(saved) }, { status: 201 });
    }

    if (mode === "gstin") {
      const parsed = onboardSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
      }

      const blocked = await rejectOutOfScopeGstinParty(parsed.data.gstin, scope);
      if (blocked) return blocked;

      const result = await verifyAndStorePartyGstin({
        gstin: parsed.data.gstin.toUpperCase(),
        createPartyIfMissing: parsed.data.save !== false,
        email: parsed.data.email || undefined,
        phone: parsed.data.phone || undefined,
        userId,
      });

      if (!result.verification.valid) {
        return NextResponse.json(
          { error: result.verification.message || "Invalid GSTIN", verification: result.verification },
          { status: 400 }
        );
      }

      if (result.partyId && parsed.data.save !== false) {
        await upsertPrimaryContactFromFields(result.partyId, {
          name: parsed.data.contactName,
          designation: parsed.data.designation,
          email: parsed.data.email,
          phone: parsed.data.phone,
        });
      }

      const savedParty = result.partyId
        ? await prisma.party.findUnique({
            where: { id: result.partyId },
            include: { addresses: true, contacts: { orderBy: partyContactOrderBy } },
          })
        : result.party;

      return NextResponse.json(
        {
          verification: result.verification,
          address: result.address,
          party: savedParty ? serializeParty(savedParty) : null,
        },
        { status: parsed.data.save === false ? 200 : 201 }
      );
    }

    const parsed = createManualSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const data = parsed.data;
    if (data.gstin) {
      const blocked = await rejectOutOfScopeGstinParty(data.gstin, scope);
      if (blocked) return blocked;
    }
    if (data.verifyGstin && data.gstin) {
      const result = await verifyAndStorePartyGstin({
        gstin: data.gstin.toUpperCase(),
        createPartyIfMissing: true,
        legalNameHint: data.legalName,
        email: data.email || undefined,
        phone: data.phone || undefined,
        userId,
      });
      if (!result.verification.valid) {
        return NextResponse.json(
          { error: result.verification.message || "Invalid GSTIN", verification: result.verification },
          { status: 400 }
        );
      }
      if (result.partyId) {
        await upsertPrimaryContactFromFields(result.partyId, {
          name: data.contactName,
          designation: data.designation,
          email: data.email,
          phone: data.phone,
        });
      }
      const party = result.partyId
        ? await prisma.party.findUniqueOrThrow({
            where: { id: result.partyId },
            include: { addresses: true, contacts: { orderBy: partyContactOrderBy } },
          })
        : null;
      return NextResponse.json(
        { verification: result.verification, party: serializeParty(party) },
        { status: 201 }
      );
    }

    const ctx = await getDefaultOrgContext();
    const count = await prisma.party.count({ where: { organisationId: ctx.organisationId } });
    const stateCode =
      data.stateCode ||
      getStateCode(data.state || "") ||
      (data.gstin ? data.gstin.slice(0, 2) : null);

    const party = await prisma.party.create({
      data: {
        organisationId: ctx.organisationId,
        createdByUserId: userId,
        code: `C-${String(count + 1).padStart(4, "0")}`,
        type: "CUSTOMER",
        legalName: data.legalName,
        tradeName: data.tradeName || null,
        gstin: data.gstin ? data.gstin.toUpperCase() : null,
        email: data.email || null,
        phone: data.phone || null,
        managedByName: data.contactName?.trim() || null,
        placeOfSupplyCode: data.placeOfSupplyCode || stateCode,
        ...(data.addressLine1
          ? {
              addresses: {
                create: {
                  type: "BILLING",
                  label: "Billing",
                  addressLine1: data.addressLine1,
                  addressLine2: data.addressLine2 || null,
                  city: data.city || "",
                  state: data.state || "",
                  stateCode: stateCode || "",
                  postalCode: data.postalCode || "",
                  countryCode: "IN",
                  isDefault: true,
                },
              },
            }
          : {}),
      },
      include: { addresses: true, contacts: true },
    });

    await upsertPrimaryContactFromFields(party.id, {
      name: data.contactName,
      designation: data.designation,
      email: data.email,
      phone: data.phone,
    });
    const saved = await prisma.party.findUniqueOrThrow({
      where: { id: party.id },
      include: { addresses: true, contacts: { orderBy: partyContactOrderBy } },
    });

    return NextResponse.json({ party: serializeParty(saved) }, { status: 201 });
  } catch (err) {
    if (isAccountingError(err)) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    console.error("POST /api/parties failed", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save client" },
      { status: 500 }
    );
  }
}
