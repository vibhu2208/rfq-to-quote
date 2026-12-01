import type { Prisma } from "@prisma/client";
import {
  vendorHasCategoryMappingWhere,
  vendorHasMeaningfulPocWhere,
} from "@/lib/vendor-meaningful-contact";

export type VendorDirectoryFilterInput = {
  mapped?: string | null;
  poc?: string | null;
};

/** Extra Prisma where clauses for the By vendor directory. Unknown values are ignored. */
export function vendorDirectoryFilters(
  input: VendorDirectoryFilterInput
): Prisma.VendorWhereInput[] {
  const filters: Prisma.VendorWhereInput[] = [];
  if (input.mapped === "yes") filters.push(vendorHasCategoryMappingWhere());
  if (input.mapped === "no") filters.push({ NOT: vendorHasCategoryMappingWhere() });
  if (input.poc === "yes") filters.push(vendorHasMeaningfulPocWhere());
  if (input.poc === "no") filters.push({ NOT: vendorHasMeaningfulPocWhere() });
  return filters;
}