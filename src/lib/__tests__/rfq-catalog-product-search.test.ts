import { describe, expect, it } from "vitest";
import {
  RFQ_CATALOG_SEARCH_DEBOUNCE_MS,
  rfqCatalogSearchOutcomeFromResponse,
  rfqCatalogSearchRequestSettles,
  rfqCatalogSearchShouldClearLoading,
} from "@/lib/rfq-catalog-product-search";

describe("rfq catalog product search guards", () => {
  it("debounces at ~280ms", () => {
    expect(RFQ_CATALOG_SEARCH_DEBOUNCE_MS).toBeGreaterThanOrEqual(250);
    expect(RFQ_CATALOG_SEARCH_DEBOUNCE_MS).toBeLessThanOrEqual(300);
  });

  it("ignores stale completions", () => {
    expect(rfqCatalogSearchRequestSettles(1, 2)).toBe(false);
    expect(rfqCatalogSearchRequestSettles(2, 2)).toBe(true);
  });

  it("maps non-200 responses to errors and clears loading", () => {
    const outcome = rfqCatalogSearchOutcomeFromResponse({
      requestId: 1,
      currentId: 1,
      aborted: false,
      ok: false,
      rows: { error: "Nope" },
      fallbackMessage: "Could not search catalog",
    });
    expect(outcome).toEqual({
      kind: "http_error",
      requestId: 1,
      message: "Could not search catalog",
    });
    expect(rfqCatalogSearchShouldClearLoading(outcome)).toBe(true);
  });

  it("keeps loading when a superseded request aborts", () => {
    const outcome = rfqCatalogSearchOutcomeFromResponse({
      requestId: 1,
      currentId: 2,
      aborted: false,
      ok: true,
      rows: [],
    });
    expect(outcome.kind).toBe("stale");
    expect(rfqCatalogSearchShouldClearLoading(outcome)).toBe(false);
  });
});