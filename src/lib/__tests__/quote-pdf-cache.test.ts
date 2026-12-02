import { describe, expect, it } from "vitest";
import {
  clearQuotePdfCacheForTests,
  getCachedQuotePdf,
  quotePdfCacheKey,
  setCachedQuotePdf,
} from "@/lib/quote-pdf-cache";

describe("quote PDF in-memory cache", () => {
  it("keys entries by quote id and updatedAt", () => {
    clearQuotePdfCacheForTests();
    const updated = new Date("2026-12-01T12:00:00.000Z");
    const key = quotePdfCacheKey("q1", updated);
    expect(key).toBe("q1:2026-12-01T12:00:00.000Z");
    setCachedQuotePdf(key, { buffer: Buffer.from("pdf"), filename: "q1.pdf" });
    expect(getCachedQuotePdf(key)?.filename).toBe("q1.pdf");
    clearQuotePdfCacheForTests();
  });
});