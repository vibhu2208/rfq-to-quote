import { describe, expect, it } from "vitest";
import { quoteUpdateSchema } from "@/lib/quote-persist";

describe("quoteUpdateSchema.quoteName", () => {
  it("accepts null and clears to empty string", () => {
    const parsed = quoteUpdateSchema.safeParse({ quoteName: null });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.quoteName).toBe("");
    }
  });

  it("trims whitespace and clears single-space to empty string", () => {
    const parsed = quoteUpdateSchema.safeParse({ quoteName: "  " });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.quoteName).toBe("");
    }
  });

  it("ignores clientSavedAt without rejecting the body", () => {
    const parsed = quoteUpdateSchema.safeParse({
      quoteName: "Site name",
      clientSavedAt: Date.now(),
    });
    expect(parsed.success).toBe(true);
  });
});