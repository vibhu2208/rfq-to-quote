import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { clampOneBasedListPage } from "@/lib/products-list-url";
import { partySupplierInclude } from "@/lib/vendor-supplier-fields";

export const vendorDirectoryListSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  whatsappId: true,
  preferredChannel: true,
  active: true,
  categories: {
    select: { id: true, category: true, subcategory: true },
    orderBy: [{ category: "asc" as const }, { subcategory: "asc" as const }],
  },
  contacts: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      isPrimary: true,
      vendorCategoryId: true,
    },
    orderBy: [{ isPrimary: "desc" as const }, { name: "asc" as const }],
    take: 12,
  },
  party: partySupplierInclude,
} satisfies Prisma.VendorSelect;

export const vendorDirectoryLightSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  active: true,
  categories: {
    select: { id: true, category: true, subcategory: true },
  },
} satisfies Prisma.VendorSelect;

type ListVendorRow = Prisma.VendorGetPayload<{
  select: typeof vendorDirectoryListSelect;
}>;

type LightVendorRow = Prisma.VendorGetPayload<{
  select: typeof vendorDirectoryLightSelect;
}>;

/** Count + page of vendors in parallel; refetch only when the page clamp moves skip. */
export async function fetchVendorDirectoryListPage(input: {
  where: Prisma.VendorWhereInput;
  orderBy: Prisma.VendorOrderByWithRelationInput[];
  requestedPage: number;
  pageSize: number;
}): Promise<{ total: number; page: number; vendors: ListVendorRow[] }> {
  const { where, orderBy, requestedPage, pageSize } = input;
  const [total, firstPageRows] = await Promise.all([
    prisma.vendor.count({ where }),
    prisma.vendor.findMany({
      where,
      select: vendorDirectoryListSelect,
      orderBy,
      skip: (requestedPage - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  const page = clampOneBasedListPage(requestedPage, total, pageSize);
  if (page === requestedPage) {
    return { total, page, vendors: firstPageRows };
  }
  const vendors = await prisma.vendor.findMany({
    where,
    select: vendorDirectoryListSelect,
    orderBy,
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  return { total, page, vendors };
}

export async function fetchVendorDirectoryLightPage(input: {
  where: Prisma.VendorWhereInput;
  orderBy: Prisma.VendorOrderByWithRelationInput[];
  requestedPage: number;
  pageSize: number;
}): Promise<{ total: number; page: number; vendors: LightVendorRow[] }> {
  const { where, orderBy, requestedPage, pageSize } = input;
  const [total, firstPageRows] = await Promise.all([
    prisma.vendor.count({ where }),
    prisma.vendor.findMany({
      where,
      select: vendorDirectoryLightSelect,
      orderBy,
      skip: (requestedPage - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  const page = clampOneBasedListPage(requestedPage, total, pageSize);
  if (page === requestedPage) {
    return { total, page, vendors: firstPageRows };
  }
  const vendors = await prisma.vendor.findMany({
    where,
    select: vendorDirectoryLightSelect,
    orderBy,
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  return { total, page, vendors };
}