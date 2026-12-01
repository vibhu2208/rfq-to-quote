import type { Prisma } from "@prisma/client";

const NON_EMPTY: Prisma.StringFilter = { not: "" };

/** Vendor has at least one displayable contact (company phone/email or a POC row). */
export function vendorHasMeaningfulPocWhere(): Prisma.VendorWhereInput {
  return {
    OR: [
      { phone: NON_EMPTY },
      { email: NON_EMPTY },
      {
        contacts: {
          some: {
            OR: [{ name: NON_EMPTY }, { email: NON_EMPTY }, { phone: NON_EMPTY }],
          },
        },
      },
    ],
  };
}

/** Vendor has at least one category mapping row (admin "Mapped"). */
export function vendorHasCategoryMappingWhere(): Prisma.VendorWhereInput {
  return {
    categories: {
      some: {
        category: NON_EMPTY,
      },
    },
  };
}