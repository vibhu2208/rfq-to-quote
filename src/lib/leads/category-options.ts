export type LeadCategoryFacetRow = {
  category?: string | null;
  parsedCategory?: string | null;
};

export function leadCategoryLabel(row: LeadCategoryFacetRow): string {
  return (row.category || row.parsedCategory || "").trim();
}

type ExtraCategoryInput = string | string[] | null | undefined;

function addExtras(set: Set<string>, extra: ExtraCategoryInput) {
  if (extra == null) return;
  if (Array.isArray(extra)) {
    for (const item of extra) {
      const trimmed = (item || "").trim();
      if (trimmed) set.add(trimmed);
    }
    return;
  }
  const trimmed = extra.trim();
  if (trimmed) set.add(trimmed);
}

/** Distinct sorted category labels for the Requirement filter (current page + server facet + active value). */
export function collectLeadCategoryOptions(
  rows: LeadCategoryFacetRow[],
  ...extras: ExtraCategoryInput[]
): string[] {
  const set = new Set<string>();
  for (const row of rows) {
    const value = leadCategoryLabel(row);
    if (value) set.add(value);
  }
  for (const extra of extras) {
    addExtras(set, extra);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}