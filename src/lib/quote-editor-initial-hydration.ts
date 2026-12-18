import {
  displayStoredQuoteLineDescription,
  hydrateQuoteEditorCatalogBinding,
  type QuoteEditorCatalogHydrateInput,
  type QuoteLineCatalogProduct,
} from "@/lib/quote-line-catalog-bind";

/** Mirrors `quotes/[id]/page.tsx` catalog fields after server-side hydrate. */
export function hydrateQuoteEditorLineCatalogFromStored(input: {
  aliasName: string;
  productId: string | null;
  customItem: boolean;
  rfqLineId: number | null;
  rfqProductSelections: unknown;
  product: QuoteLineCatalogProduct | null;
  catalogName: string;
  catalogCode: string;
  catalogSourceId: string | null;
}): {
  productId: string | null;
  catalogName: string;
  catalogCode: string;
  catalogSourceId: string | null;
} {
  const productId = hydrateQuoteEditorCatalogBinding({
    aliasName: input.aliasName,
    productId: input.productId,
    customItem: input.customItem,
    rfqLineId: input.rfqLineId,
    rfqProductSelections: input.rfqProductSelections,
    product: input.product,
  });
  if (productId) {
    return {
      productId,
      catalogName: input.catalogName,
      catalogCode: input.catalogCode,
      catalogSourceId: input.catalogSourceId,
    };
  }
  return {
    productId: null,
    catalogName: "",
    catalogCode: "",
    catalogSourceId: null,
  };
}

export function hydrateQuoteEditorLineDescriptionFromStored(input: {
  aliasName: string;
  lineDescription: string;
  productId: string | null;
  customItem: boolean;
  rfqLineId: number | null;
  rfqProductSelections: unknown;
  product: QuoteLineCatalogProduct | null;
}): string {
  const hydrate: QuoteEditorCatalogHydrateInput = {
    aliasName: input.aliasName,
    productId: input.productId,
    customItem: input.customItem,
    rfqLineId: input.rfqLineId,
    rfqProductSelections: input.rfqProductSelections,
    product: input.product,
  };
  return displayStoredQuoteLineDescription({
    aliasName: input.aliasName,
    lineDescription: input.lineDescription,
    hydrate,
  });
}