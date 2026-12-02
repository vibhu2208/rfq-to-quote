import type { PickableProduct } from "@/components/rfq-product-picker";

export type RfqWorkspaceLineRef = {
  lineNumber: number;
};

/** Whether the line already has a catalog pick with a positive sell price. */
export function rfqLineHasPricedCatalogPick(input: {
  lineNumber: number;
  lineSelection: Record<number, string | undefined>;
  pricedProductIds: ReadonlySet<string>;
}): boolean {
  const selectedId = input.lineSelection[input.lineNumber];
  return Boolean(selectedId && input.pricedProductIds.has(selectedId));
}

/**
 * Global workspace search must not overwrite an existing line pick (defaults to line 1).
 * Returns null to add a new RFQ line, or the sole line when only one exists.
 */
export function resolveGlobalCatalogPickTargetLine(
  itemMatches: RfqWorkspaceLineRef[]
): number | null {
  if (itemMatches.length <= 1) {
    return itemMatches[0]?.lineNumber ?? null;
  }
  return null;
}

export function catalogProductHasListPrice(product: PickableProduct): boolean {
  const last = product.lastPrice;
  if (last != null && last > 0) return true;
  return product.offerPrice > 0;
}