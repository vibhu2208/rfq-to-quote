export type VendorMappingCategoryListFilter =
  | "all"
  | "unmapped"
  | "no-subcategory"
  | "gap";

export function vendorMappingCategoryFilterActive(
  categoryQuery: string,
  categoryListFilter: VendorMappingCategoryListFilter
): boolean {
  return Boolean(categoryQuery.trim()) || categoryListFilter !== "all";
}

export function vendorMappingSelectedCategoryVisible(
  filteredCategories: ReadonlyArray<{ category: string }>,
  selectedCategory: string
): boolean {
  return filteredCategories.some((row) => row.category === selectedCategory);
}

/** Right panel should hide stale category details when the active filter excludes the selection. */
export function shouldShowVendorMappingCategoryDetail(
  filteredCategories: ReadonlyArray<{ category: string }>,
  selectedCategory: string,
  categoryQuery: string,
  categoryListFilter: VendorMappingCategoryListFilter
): boolean {
  if (filteredCategories.length === 0) return false;
  if (
    !vendorMappingCategoryFilterActive(categoryQuery, categoryListFilter)
  ) {
    return true;
  }
  return vendorMappingSelectedCategoryVisible(filteredCategories, selectedCategory);
}