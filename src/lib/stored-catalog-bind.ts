import { catalogBindingLooksMismatched } from "@/lib/product-match";
import type { LineSelectionSource } from "@/lib/rfq-line-selection";

export type StoredCatalogProduct = {
  name: string;
  description?: string | null;
};

export function catalogProductBindingText(product: StoredCatalogProduct): string {
  return `${product.name} ${product.description || ""}`.trim();
}

/** Auto / suggested picks must agree with explicit RFQ specs; manual picks are kept. */
export function storedCatalogBindingAllowed(
  requirementText: string,
  product: StoredCatalogProduct,
  opts?: { selectionSource?: LineSelectionSource | null }
): boolean {
  if (opts?.selectionSource === "manual") return true;
  const req = requirementText.trim();
  if (!req) return true;
  return !catalogBindingLooksMismatched(req, catalogProductBindingText(product));
}

export function isManualLineSelection(
  lineNumber: number,
  selectionSource: Record<string, LineSelectionSource> | undefined
): boolean {
  return selectionSource?.[String(lineNumber)] === "manual";
}