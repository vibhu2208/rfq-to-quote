import { describe, expect, it } from "vitest";
import {
  pickConvertCatalogMatch,
  pickOverallConvertMatch,
} from "@/lib/convert-quote-auto-bind";
import type { RequirementMatch } from "@/lib/product-match";
import { HIGH_CONFIDENCE_MATCH_SCORE } from "@/lib/rfq-workspace";

function reqMatch(
  description: string,
  product: { id: string; name: string; score: number }
): RequirementMatch {
  return {
    lineNumber: 1,
    requirement: {
      lineNumber: 1,
      description,
      quantity: 1,
      unit: "nos",
    },
    keywords: [],
    matches: [
      {
        score: product.score,
        product: {
          id: product.id,
          name: product.name,
          description: product.name,
          code: product.id,
          unit: "nos",
          offerPrice: 1200,
          lastPrice: null,
          taxRate: 18,
          matchedTokens: [],
        },
      },
    ],
  };
}

describe("convert-quote auto bind", () => {
  it("binds strong suggestion when auto-bind would be blocked by zero stock", () => {
    const item = reqMatch("8CH DVR", {
      id: "dvr-8",
      name: "8CH DVR",
      score: HIGH_CONFIDENCE_MATCH_SCORE + 5,
    });
    const stockLookup = () => 0;
    const picked = pickConvertCatalogMatch(item, {}, stockLookup);
    expect(picked?.product.id).toBe("dvr-8");
  });

  it("falls back to overall strong match for single-line RFQs", () => {
    const item = reqMatch("kit", {
      id: "kit-1",
      name: "CCTV kit",
      score: HIGH_CONFIDENCE_MATCH_SCORE + 2,
    });
    const picked = pickOverallConvertMatch(
      item.matches,
      "CCTV kit",
      () => 0
    );
    expect(picked?.product.id).toBe("kit-1");
  });
});