import { normalizeVendorCategory } from "@/lib/vendor-schema";

export type VendorMappingContactRef = {
  id?: string | null;
  name?: string | null;
  role?: string | null;
  email?: string | null;
  phone?: string | null;
  vendorCategoryId?: string | null;
};

function normalizeCompanyPocNameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Company-level row with only the vendor/company name and empty role, email, and phone.
 * Matches live directory placeholders (e.g. "107 Regiment" with no contact fields).
 */
export function isPlaceholderCompanyPoc(
  contact: VendorMappingContactRef,
  vendorName: string
): boolean {
  const role = String(contact.role || "").trim();
  const email = String(contact.email || "").trim();
  const phone = String(contact.phone || "").trim();
  if (role || email || phone) return false;

  const name = String(contact.name || "").trim();
  if (!name) return true;

  return (
    normalizeCompanyPocNameKey(name) ===
    normalizeCompanyPocNameKey(String(vendorName || ""))
  );
}

/** Company-level contacts that carry real person or reachability data. */
export function filterRealCompanyLevelContacts<T extends VendorMappingContactRef>(
  contacts: T[] | null | undefined,
  vendorName: string
): T[] {
  return filterCompanyLevelContacts(contacts).filter(
    (contact) => !isPlaceholderCompanyPoc(contact, vendorName)
  );
}

export function countRealCompanyLevelContacts(
  contacts: VendorMappingContactRef[] | null | undefined,
  vendorName: string
): number {
  return filterRealCompanyLevelContacts(contacts, vendorName).length;
}

function normalizeContactEmail(email: string | null | undefined): string {
  return String(email || "")
    .trim()
    .toLowerCase();
}

function normalizeContactPhoneKey(phone: string | null | undefined): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

function mappedContactDedupeKey(contact: VendorMappingContactRef): string | null {
  const id = String(contact.id || "").trim();
  if (id) return `id:${id}`;
  const email = normalizeContactEmail(contact.email);
  if (email) return `email:${email}`;
  const phone = normalizeContactPhoneKey(contact.phone);
  if (phone) return `phone:${phone}`;
  return null;
}

/** Company-level POC rows (not tied to a category mapping). */
export function filterCompanyLevelContacts<T extends VendorMappingContactRef>(
  contacts: T[] | null | undefined
): T[] {
  return (contacts || []).filter((contact) => !contact.vendorCategoryId);
}

/** Unique POCs assigned to one or more category mappings (deduped like company POC list). */
export function countUniqueMappedPocs(
  contacts: VendorMappingContactRef[] | null | undefined,
  vendorName?: string
): number {
  const keys = new Set<string>();
  let anonymous = 0;
  for (const contact of contacts || []) {
    if (!contact.vendorCategoryId) continue;
    if (vendorName && isPlaceholderCompanyPoc(contact, vendorName)) continue;
    const key = mappedContactDedupeKey(contact);
    if (key) keys.add(key);
    else anonymous += 1;
  }
  return keys.size + anonymous;
}

/** One vendor↔category mapping row (subcategory may be empty = category-only). */
export type VendorMappingRef = {
  category?: string | null;
  subcategory?: string | null;
};

/** Category-only maps use an empty subcategory cell ("—"), not a real subcategory. */
export function isCategoryOnlyMapping(
  mapping: Pick<VendorMappingRef, "subcategory">
): boolean {
  return !String(mapping.subcategory || "").trim();
}

/** Named subcategory buckets can be removed; category-level (pseudo) buckets cannot. */
export function canRemoveSubcategoryBucket(
  subcategory: string | null | undefined
): boolean {
  return !isCategoryOnlyMapping({ subcategory });
}

/** Unique non-empty categories (not mapping-row count). */
export function countVendorMappingCategories(
  mappings: VendorMappingRef[] | null | undefined
): number {
  const categories = new Set<string>();
  for (const row of mappings || []) {
    const category = normalizeVendorCategory(String(row.category || "").trim());
    if (category) categories.add(category);
  }
  return categories.size;
}

/** Named subcategories only — category-only rows are excluded. */
export function countVendorMappingSubcategories(
  mappings: VendorMappingRef[] | null | undefined
): number {
  let count = 0;
  for (const row of mappings || []) {
    if (!isCategoryOnlyMapping(row)) count += 1;
  }
  return count;
}

/** Heading for one category group on the By vendor table. */
export function vendorMappingGroupLabel(
  mappings: VendorMappingRef[] | null | undefined
): string {
  const named = countVendorMappingSubcategories(mappings);
  const categoryOnly = (mappings || []).some((row) => isCategoryOnlyMapping(row));
  if (named === 0 && categoryOnly) return "Category-level";
  const noun = named === 1 ? "subcategory" : "subcategories";
  if (categoryOnly) return `${named} ${noun} · category-level`;
  return `${named} ${noun}`;
}

export function countNamedSubcategoryRows(
  rows: Array<{ subcategory?: string | null }> | null | undefined
): number {
  return (rows || []).filter((row) => String(row.subcategory || "").trim()).length;
}

export type TaxonomyCoverageRow = {
  category: string;
  subcategories: Array<{ subcategory?: string | null; vendorCount: number }>;
};

export type TaxonomyCoverageSummary = {
  categories: number;
  namedSubcategories: number;
  categoryLevelLinks: number;
  vendorLinks: number;
  categoriesWithNoNamedSubcategory: number;
  categoriesWithNoVendors: number;
  namedSubcategoriesWithNoVendor: number;
};

/** Defined coverage totals for the vendor-mapping header and filters. */
export function summarizeTaxonomyCoverage(
  rows: TaxonomyCoverageRow[] | null | undefined
): TaxonomyCoverageSummary {
  const summary: TaxonomyCoverageSummary = {
    categories: 0,
    namedSubcategories: 0,
    categoryLevelLinks: 0,
    vendorLinks: 0,
    categoriesWithNoNamedSubcategory: 0,
    categoriesWithNoVendors: 0,
    namedSubcategoriesWithNoVendor: 0,
  };
  for (const row of rows || []) {
    summary.categories += 1;
    const subs = row.subcategories || [];
    const named = subs.filter((sub) => String(sub.subcategory || "").trim());
    const level = subs.filter((sub) => !String(sub.subcategory || "").trim());
    if (named.length === 0) summary.categoriesWithNoNamedSubcategory += 1;
    summary.namedSubcategories += named.length;
    summary.namedSubcategoriesWithNoVendor += named.filter(
      (sub) => (sub.vendorCount || 0) <= 0
    ).length;
    const levelLinks = level.reduce((sum, sub) => sum + (sub.vendorCount || 0), 0);
    const links = subs.reduce((sum, sub) => sum + (sub.vendorCount || 0), 0);
    summary.categoryLevelLinks += levelLinks;
    summary.vendorLinks += links;
    if (links <= 0) summary.categoriesWithNoVendors += 1;
  }
  return summary;
}
