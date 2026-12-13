import { describe, expect, it } from "vitest";
import {
  PRODUCT_LAST_PRICE_NON_NEGATIVE_MESSAGE,
  productLastPriceBlocksSave,
  productLastPriceFieldError,
  productLastPriceParsedForSave,
} from "@/lib/product-last-price-input";

describe("RFQ matched product last price input", () => {
  it("flags negative drafts and blocks save without coercing", () => {
    expect(productLastPriceFieldError("-100")).toBe(
      PRODUCT_LAST_PRICE_NON_NEGATIVE_MESSAGE
    );
    expect(productLastPriceFieldError("-")).toBe(
      PRODUCT_LAST_PRICE_NON_NEGATIVE_MESSAGE
    );
    expect(productLastPriceBlocksSave("-100")).toBe(true);
    expect(productLastPriceParsedForSave("-100")).toBe(0);
  });

  it("allows empty and non-negative values", () => {
    expect(productLastPriceFieldError("")).toBeNull();
    expect(productLastPriceFieldError("0")).toBeNull();
    expect(productLastPriceFieldError("46.14")).toBeNull();
    expect(productLastPriceBlocksSave("46.14")).toBe(false);
    expect(productLastPriceParsedForSave("46.14")).toBe(46.14);
  });
});