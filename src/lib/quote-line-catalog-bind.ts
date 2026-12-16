import { catalogBindingLooksMismatched } from "@/lib/product-match";
import { parseStoredProductSelections } from "@/lib/convert-quote-auto-bind";
import { isManualLineSelection } from "@/lib/stored-catalog-bind";

export type QuoteLineCatalogProduct = {
  name: string;
  description?: string | null;
};

export type QuoteEditorCatalogHydrateInput = {
  /** Client requirement wording on the quote line. */
  aliasName: string;
  productId: string | null;
  customItem?: boolean;
  rfqLineId?: number | null;
  rfqProductSelections?: unknown;
  product?: QuoteLineCatalogProduct | null;
};

export function quoteLineCatalogSpecMismatched(
  aliasName: string,
  product: QuoteLineCatalogProduct
): boolean {
  const requirementText = aliasName.trim();
  if (!requirementText) return false;
  const productText = `${product.name} ${product.description || ""}`.trim();
  return catalogBindingLooksMismatched(requirementText, productText);
}

/**
 * True when a stored quote line should show no catalog SKU (hydrate only; DB untouched).
 * Manual RFQ/quote picks and quote-only overrides are kept even if specs disagree.
 */
export function shouldDetachMismatchedQuoteCatalogBinding(
  input: QuoteEditorCatalogHydrateInput
): boolean {
  if (input.customItem || !input.productId || !input.product) return false;
  if (!quoteLineCatalogSpecMismatched(input.aliasName, input.product)) return false;

  const stored = parseStoredProductSelections(input.rfqProductSelections ?? null);
  const lineKey =
    input.rfqLineId != null && Number.isFinite(input.rfqLineId)
      ? String(input.rfqLineId)
      : null;

  if (stored && lineKey) {
    const rfqPick = stored.lineSelection?.[lineKey];
    if (rfqPick && rfqPick !== input.productId) {
      return false;
    }
    if (isManualLineSelection(input.rfqLineId!, stored.selectionSource)) {
      return false;
    }
    if (stored.selectionSource?.[lineKey] === "auto") {
      return true;
    }
    if (rfqPick === input.productId) {
      return true;
    }
  }

  return true;
}

/** Editor/catalog chip binding after reading a stored quote line (server initial or API refresh). */
export function hydrateQuoteEditorCatalogBinding(
  input: QuoteEditorCatalogHydrateInput
): string | null {
  if (shouldDetachMismatchedQuoteCatalogBinding(input)) return null;
  return input.productId;
}

/** @deprecated Use {@link hydrateQuoteEditorCatalogBinding} — kept for simple call sites. */
export function detachMismatchedQuoteCatalogBinding(input: {
  aliasName: string;
  productId: string | null;
  product?: QuoteLineCatalogProduct | null;
}): string | null {
  return hydrateQuoteEditorCatalogBinding(input);
}