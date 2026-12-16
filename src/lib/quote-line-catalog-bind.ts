import { catalogBindingLooksMismatched } from "@/lib/product-match";
import { parseStoredProductSelections } from "@/lib/convert-quote-auto-bind";
import { isManualLineSelection } from "@/lib/stored-catalog-bind";
import { quoteLineDetails } from "@/lib/quote-format";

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

function normalizeComparableLineText(text: string | null | undefined): string {
  return (text ?? "").trim().replace(/\s+/g, " ");
}

/** True when a stored line description is the catalog product text (ignoring trivial whitespace). */
export function quoteLineDescriptionMatchesCatalogProduct(
  lineDescription: string | null | undefined,
  catalogProductDescription: string | null | undefined
): boolean {
  const line = normalizeComparableLineText(lineDescription);
  const catalog = normalizeComparableLineText(catalogProductDescription);
  return line.length > 0 && line === catalog;
}

/**
 * Display-only: hide catalog product description copied onto a line whose auto binding
 * is detached. User-written descriptions that differ from the catalog text are kept.
 */
export function displayStoredQuoteLineDescription(input: {
  aliasName: string;
  lineDescription: string;
  hydrate: QuoteEditorCatalogHydrateInput;
}): string {
  const catalogDesc = input.hydrate.product?.description ?? "";
  if (
    shouldDetachMismatchedQuoteCatalogBinding(input.hydrate) &&
    quoteLineDescriptionMatchesCatalogProduct(input.lineDescription, catalogDesc)
  ) {
    return "";
  }

  const fromLine = quoteLineDetails(input.aliasName, input.lineDescription);
  if (fromLine.trim()) return fromLine;

  if (
    !shouldDetachMismatchedQuoteCatalogBinding(input.hydrate) &&
    catalogDesc.trim()
  ) {
    return catalogDesc.trim();
  }

  return "";
}

/**
 * PDF/display buffer only: pass stored `li.description` through unchanged unless a
 * detached auto binding copied the catalog product description onto the line.
 */
export function pdfStoredQuoteLineDescription(input: {
  lineDescription: string;
  hydrate: QuoteEditorCatalogHydrateInput;
}): string {
  const catalogDesc = input.hydrate.product?.description ?? "";
  if (
    shouldDetachMismatchedQuoteCatalogBinding(input.hydrate) &&
    quoteLineDescriptionMatchesCatalogProduct(input.lineDescription, catalogDesc)
  ) {
    return "";
  }
  return input.lineDescription;
}

/** @deprecated Use {@link hydrateQuoteEditorCatalogBinding} — kept for simple call sites. */
export function detachMismatchedQuoteCatalogBinding(input: {
  aliasName: string;
  productId: string | null;
  product?: QuoteLineCatalogProduct | null;
}): string | null {
  return hydrateQuoteEditorCatalogBinding(input);
}