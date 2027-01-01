import { describe, expect, it } from "vitest";
import { sanitizeSignedDecimalDraft } from "@/lib/percent-input";

describe("sanitizeSignedDecimalDraft (KAN-273)", () => {
  it("keeps a leading minus while typing", () => {
    expect(sanitizeSignedDecimalDraft("-")).toBe("-");
    expect(sanitizeSignedDecimalDraft("-10")).toBe("-10");
    expect(sanitizeSignedDecimalDraft("-100.5")).toBe("-100.5");
  });

  it("does not strip minus like the unsigned sanitizer", () => {
    expect(sanitizeSignedDecimalDraft("-10")).not.toBe("10");
  });
});