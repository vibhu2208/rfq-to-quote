import type { Prisma } from "@prisma/client";

const vendorCategorySelect = {
  id: true,
  vendorId: true,
  category: true,
  subcategory: true,
  keywords: true,
  mapPriority: true,
  isPreferred: true,
} satisfies Prisma.VendorCategorySelect;

const vendorContactSelect = {
  id: true,
  vendorId: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  isPrimary: true,
  vendorCategoryId: true,
  vendorCategory: {
    select: {
      id: true,
      category: true,
      subcategory: true,
    },
  },
} satisfies Prisma.VendorContactSelect;

export const vendorDetailPartySelect = {
  select: {
    code: true,
    gstin: true,
    remarks: true,
    addresses: {
      where: { type: "BILLING" as const },
      take: 1,
      select: { city: true, state: true },
    },
  },
} satisfies Prisma.PartyDefaultArgs;

export function vendorDetailSelect(light: boolean): Prisma.VendorSelect {
  return {
    id: true,
    partyId: true,
    name: true,
    phone: true,
    email: true,
    whatsappId: true,
    preferredChannel: true,
    active: true,
    isLedgerHead: true,
    createdAt: true,
    updatedAt: true,
    party: vendorDetailPartySelect,
    categories: {
      select: vendorCategorySelect,
      orderBy: [{ category: "asc" as const }, { subcategory: "asc" as const }],
    },
    contacts: {
      select: vendorContactSelect,
      orderBy: [{ isPrimary: "desc" as const }, { name: "asc" as const }],
    },
    ...(light
      ? {}
      : {
          productHistory: {
            select: {
              id: true,
              vendorId: true,
              productKey: true,
              lastPrice: true,
              lastQuotedAt: true,
              sourceRfqId: true,
              createdAt: true,
              updatedAt: true,
            },
            orderBy: { lastQuotedAt: "desc" as const },
            take: 25,
          },
        }),
  };
}

export const outreachSupplementVendorSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  whatsappId: true,
  preferredChannel: true,
  categories: {
    select: {
      id: true,
      category: true,
      subcategory: true,
    },
    orderBy: [{ category: "asc" as const }, { subcategory: "asc" as const }],
  },
  contacts: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isPrimary: true,
      vendorCategoryId: true,
    },
    orderBy: [{ isPrimary: "desc" as const }, { name: "asc" as const }],
  },
} satisfies Prisma.VendorSelect;

export const rfqVendorMatchRfqSelect = {
  id: true,
  parsedCategory: true,
  parsedSpecs: true,
  subject: true,
  rawText: true,
  updatedAt: true,
} satisfies Prisma.RfqSelect;