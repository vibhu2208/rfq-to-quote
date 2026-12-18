import { describe, expect, it } from "vitest";
import { normalizeMarketplaceComparison } from "@/lib/marketplace/store";

describe("normalizeMarketplaceComparison", () => {
  const fetchedAt = "2026-11-19T04:53:00.000Z";

  it("KAN-3: sanitizes legacy Apify 402 JSON in stored errors", () => {
    const rawJson =
      '{"type":"concurrent-runs-limit-exceeded","message":"Too many concurrent runs"}';
    const result = normalizeMarketplaceComparison(
      {
        query: "test product",
        errors: [
          `Line 3: Flipkart: Apify error 402: ${rawJson}`,
          `Line 3: IndiaMART: Apify error 402: ${rawJson}`,
        ],
        amazon: [],
        flipkart: [],
        indiamart: [],
      },
      fetchedAt
    );

    expect(result?.errors).toHaveLength(2);
    for (const msg of result?.errors ?? []) {
      expect(msg).toMatch(/Line 3:/i);
      expect(msg).not.toMatch(/Apify|concurrent-runs|\{/);
    }
  });

  it("sanitizes per-line timeout dumps without rewriting stored JSON blob", () => {
    const stored = {
      query: "cable",
      errors: ["Line 1: timed out after 12s", "Line 2: IndiaMART: timed out after 12s"],
      amazon: [],
      flipkart: [],
      indiamart: [],
    };
    const result = normalizeMarketplaceComparison(stored, fetchedAt);
    expect(result?.errors?.[0]).toMatch(/timed out/i);
    expect(result?.errors?.[0]).not.toMatch(/12s/);
    expect(result?.errors?.[1]).toMatch(/IndiaMART timed out/i);
  });

  it("leaves already-friendly errors unchanged", () => {
    const friendly =
      "Line 2: Flipkart is busy right now and was skipped. Try again in a few minutes.";
    const result = normalizeMarketplaceComparison(
      {
        query: "monitor",
        errors: [friendly],
        amazon: [],
        flipkart: [],
        indiamart: [],
      },
      fetchedAt
    );
    expect(result?.errors).toEqual([friendly]);
  });
});