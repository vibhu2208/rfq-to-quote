import { describe, expect, it } from "vitest";
import {
  buildConvertLineSelectionFromMatches,
  pickConvertCatalogMatch,
} from "@/lib/convert-quote-auto-bind";
import type { RequirementMatch } from "@/lib/product-match";
import { HIGH_CONFIDENCE_MATCH_SCORE } from "@/lib/rfq-workspace";
import { catalogSellPrice } from "@/lib/product-price";

/** Drawer-style convert: no productSelections body — server auto-binds strong suggestions. */
describe("drawer convert binds catalog prices", () => {
  const item: RequirementMatch = {
    lineNumber: 1,
    requirement: {
      lineNumber: 1,
      description: "8CH DVR",
      quantity: 1,
      unit: "nos",
    },
    keywords: [],
    matches: [
      {
        score: HIGH_CONFIDENCE_MATCH_SCORE + 3,
        product: {
          id: "dvr-8",
          name: "8CH DVR",
          description: "8 channel DVR",
          code: "DVR-8",
          unit: "nos",
          offerPrice: 0,
          lastPrice: 12500,
          taxRate: 18,
          matchedTokens: [],
        },
      },
    ],
  };

  it("produces linked line with non-zero sell price from hybrid match product", () => {
    const lineSelection = buildConvertLineSelectionFromMatches(
      [item],
      null,
      () => 0
    );
    const bound = pickConvertCatalogMatch(item, lineSelection, () => 0);
    expect(bound?.product.id).toBe("dvr-8");
    const sell = catalogSellPrice(bound!.product);
    expect(sell).toBeGreaterThan(0);
  });
});