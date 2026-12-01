import type { Prisma } from "@prisma/client";

export type VendorPocContact = {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
};

export type VendorPocShape = {
  name: string;
  phone?: string | null;
  email?: string | null;
  contacts?: VendorPocContact[];
};

export function trimContactField(value: string | null | undefined): string {
  return String(value ?? "").trim();
}

/** Non-empty vendor.phone/email or any contact with non-empty phone or email (trimmed). */
export function vendorHasPoc(vendor: VendorPocShape): boolean {
  if (trimContactField(vendor.phone) || trimContactField(vendor.email)) {
    return true;
  }
  for (const contact of vendor.contacts ?? []) {
    if (trimContactField(contact.phone) || trimContactField(contact.email)) {
      return true;
    }
  }
  return false;
}

const MISC_PLACEHOLDER: Prisma.VendorCategoryWhereInput = {
  AND: [
    { category: { equals: "Misc", mode: "insensitive" } },
    { subcategory: "" },
  ],
};

/** Mapped = at least one category that is not the auto Misc / empty-subcategory placeholder. */
export function vendorIsMappedCategoryWhere(): Prisma.VendorCategoryWhereInput {
  return { NOT: MISC_PLACEHOLDER };
}

export function vendorIsUnmappedCategories(
  categories: Array<{ category: string; subcategory: string }>
): boolean {
  if (categories.length === 0) return true;
  return categories.every(
    (row) =>
      row.category.trim().toLowerCase() === "misc" &&
      trimContactField(row.subcategory) === ""
  );
}

export const vendorHasMeaningfulPocWhere = (): Prisma.VendorWhereInput => ({
  OR: [
    {
      AND: [{ phone: { not: null } }, { NOT: { phone: "" } }],
    },
    {
      AND: [{ email: { not: null } }, { NOT: { email: "" } }],
    },
    {
      contacts: {
        some: {
          OR: [{ NOT: { phone: "" } }, { NOT: { email: "" } }],
        },
      },
    },
  ],
});

export function vendorHasCategoryMappingWhere(): Prisma.VendorWhereInput {
  return { categories: { some: vendorIsMappedCategoryWhere() } };
}

export type VendorDirectoryFilterInput = {
  mapped?: string | null;
  poc?: string | null;
};

/** Prisma AND clauses for directory filters (mapped / POC). */
export function vendorDirectoryFilterClauses(
  input: VendorDirectoryFilterInput
): Prisma.VendorWhereInput[] {
  const filters: Prisma.VendorWhereInput[] = [];
  if (input.mapped === "yes") {
    filters.push(vendorHasCategoryMappingWhere());
  }
  if (input.mapped === "no") {
    filters.push({ NOT: vendorHasCategoryMappingWhere() });
  }
  if (input.poc === "yes") {
    filters.push(vendorHasMeaningfulPocWhere());
  }
  if (input.poc === "no") {
    filters.push({ NOT: vendorHasMeaningfulPocWhere() });
  }
  return filters;
}

export function vendorContactColumnLines(vendor: VendorPocShape): {
  primary: string;
  secondary: string | null;
} {
  if (!vendorHasPoc(vendor)) {
    return { primary: "—", secondary: null };
  }
  const phone = trimContactField(vendor.phone);
  const email = trimContactField(vendor.email);
  if (phone) {
    return { primary: phone, secondary: email || null };
  }
  for (const contact of vendor.contacts ?? []) {
    const cPhone = trimContactField(contact.phone);
    const cEmail = trimContactField(contact.email);
    if (cPhone) {
      return { primary: cPhone, secondary: cEmail || email || null };
    }
    if (cEmail) {
      return { primary: cEmail, secondary: null };
    }
  }
  if (email) {
    return { primary: email, secondary: null };
  }
  return { primary: "—", secondary: null };
}