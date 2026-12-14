import {
  parseProductNonNegativeNumber,
  productNonNegativeFieldError,
} from "@/lib/products/product-form-validation";
import { QUOTE_FOOTER_NON_NEGATIVE_MESSAGE } from "@/lib/quote-footer-numeric";

export { QUOTE_FOOTER_NON_NEGATIVE_MESSAGE as PRODUCT_LAST_PRICE_NON_NEGATIVE_MESSAGE };

export function productLastPriceFieldError(draft: string): string | null {
  return productNonNegativeFieldError(draft, "price");
}

export function productLastPriceBlocksSave(draft: string): boolean {
  return productLastPriceFieldError(draft) != null;
}

export function productLastPriceParsedForSave(draft: string): number {
  return parseProductNonNegativeNumber(draft);
}