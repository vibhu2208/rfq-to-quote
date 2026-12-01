type IdMatch = { product: { id: string } };

type ItemMatch = { matches: IdMatch[] };

type ProductSelectionsLike = {
  selectedIds?: string[];
  lineSelection?: Record<string, string>;
  extras?: Array<{ product: { id: string } }>;
};

/** Product ids shown in the RFQ workspace — scoped stock map fetches only these rows. */
export function collectRfqWorkspaceProductIds(input: {
  matches: IdMatch[];
  itemMatches: ItemMatch[];
  extraMatchesByLine: Record<number, IdMatch[]>;
  lineSelection: Record<number, string>;
  productSelections?: ProductSelectionsLike | null;
}): string[] {
  const ids = new Set<string>();
  for (const match of input.matches) ids.add(match.product.id);
  for (const item of input.itemMatches) {
    for (const match of item.matches) ids.add(match.product.id);
  }
  for (const extras of Object.values(input.extraMatchesByLine)) {
    for (const match of extras) ids.add(match.product.id);
  }
  for (const id of Object.values(input.lineSelection)) {
    if (id) ids.add(id);
  }
  const saved = input.productSelections;
  for (const id of saved?.selectedIds || []) {
    if (id) ids.add(id);
  }
  for (const [_, id] of Object.entries(saved?.lineSelection || {})) {
    if (id) ids.add(id);
  }
  for (const extra of saved?.extras || []) {
    if (extra.product?.id) ids.add(extra.product.id);
  }
  return [...ids];
}