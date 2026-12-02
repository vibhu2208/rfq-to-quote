import { describe, expect, it } from "vitest";
import {
  buildQuotePdfRequestUrl,
  quotePdfEtag,
  quotePdfVersionMs,
} from "@/lib/quote-pdf-version";

describe("quote PDF versioning", () => {
  it("builds version ms from ISO updatedAt", () => {
    const iso = "2026-12-01T12:00:00.000Z";
    expect(quotePdfVersionMs(iso)).toBe(String(Date.parse(iso)));
  });

  it("appends preview and v query params", () => {
    expect(
      buildQuotePdfRequestUrl("q-1", {
        preview: true,
        versionMs: "1730000000000",
      })
    ).toBe("/api/quotes/q-1/pdf?preview=1&v=1730000000000");
  });

  it("builds ETag from quote id and updatedAt", () => {
    const updated = new Date("2026-12-01T12:00:00.000Z");
    expect(quotePdfEtag("q-1", updated)).toBe(
      `"q-1:${updated.getTime()}"`
    );
  });
});