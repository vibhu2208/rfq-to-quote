export type VendorMappingCategoryListFilter =
  | "all"
  | "unmapped"
  | "no-subcategory"
  | "gap";

export type VendorMappingTaxonomyCategory = {
  category: string;
  vendorCount: number;
  subcategories: ReadonlyArray<{
    subcategory: string;
    vendorCount: number;
  }>;
};

export function filterVendorMappingCategories<
  T extends VendorMappingTaxonomyCategory,
>(
  taxonomy: ReadonlyArray<T>,
  categoryQuery: string,
  categoryListFilter: VendorMappingCategoryListFilter
): T[] {
  const q = categoryQuery.trim().toLowerCase();
  return taxonomy.filter((row) => {
    if (
      q &&
      !row.category.toLowerCase().includes(q) &&
      !row.subcategories.some((sub) =>
        sub.subcategory.toLowerCase().includes(q)
      )
    ) {
      return false;
    }
    const named = row.subcategories.filter((sub) => sub.subcategory.trim());
    if (categoryListFilter === "unmapped") return row.vendorCount === 0;
    if (categoryListFilter === "no-subcategory") return named.length === 0;
    if (categoryListFilter === "gap") {
      return named.some((sub) => sub.vendorCount === 0);
    }
    return true;
  });
}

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

/**
 * When a category filter is active and the current selection is excluded, pick the first
 * matching sidebar row so the detail panel stays in sync with the list.
 */
export function resolveVendorMappingFallbackCategory(
  filteredCategories: ReadonlyArray<{ category: string }>,
  selectedCategory: string,
  categoryQuery: string,
  categoryListFilter: VendorMappingCategoryListFilter
): string | null {
  if (filteredCategories.length === 0) return null;
  if (!vendorMappingCategoryFilterActive(categoryQuery, categoryListFilter)) {
    return null;
  }
  if (vendorMappingSelectedCategoryVisible(filteredCategories, selectedCategory)) {
    return null;
  }
  return filteredCategories[0]?.category ?? null;
}

export type VendorMappingCategoryPanelEmptyState =
  | "no-matches"
  | "select-from-list";

/** Right-panel placeholder when category details are not shown. */
export function vendorMappingCategoryPanelEmptyState(
  filteredCategories: ReadonlyArray<{ category: string }>,
  selectedCategory: string,
  categoryQuery: string,
  categoryListFilter: VendorMappingCategoryListFilter
): VendorMappingCategoryPanelEmptyState | null {
  if (
    shouldShowVendorMappingCategoryDetail(
      filteredCategories,
      selectedCategory,
      categoryQuery,
      categoryListFilter
    )
  ) {
    return null;
  }
  if (filteredCategories.length === 0) return "no-matches";
  return "select-from-list";
}