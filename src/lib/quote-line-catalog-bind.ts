import { catalogBindingLooksMismatched } from "@/lib/product-match";

export type QuoteLineCatalogProduct = {
  name: string;
  description?: string | null;
};

/** Drop auto-bound catalog ids that contradict the client requirement (display / hydrate only). */
export function detachMismatchedQuoteCatalogBinding(input: {
  aliasName: string;
  productId: string | null;
  product?: QuoteLineCatalogProduct | null;
}): string | null {
  if (!input.productId || !input.product) return input.productId;
  const requirementText = input.aliasName.trim();
  if (!requirementText) return input.productId;
  const productText = `${input.product.name} ${input.product.description || ""}`.trim();
  if (catalogBindingLooksMismatched(requirementText, productText)) {
    return null;
  }
  return input.productId;
}