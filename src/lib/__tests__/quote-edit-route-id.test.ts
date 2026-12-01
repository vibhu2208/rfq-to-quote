import { describe, expect, it } from "vitest";

/** Mirrors /quotes/[id] route param handling. */
function shouldResolveQuoteNumberParam(param: string): boolean {
  return /^Q-\d{4}-/i.test(param);
}

describe("quote editor route param", () => {
  it("recognizes public quote numbers in the URL", () => {
    expect(shouldResolveQuoteNumberParam("Q-2026-0166")).toBe(true);
    expect(shouldResolveQuoteNumberParam("clxyz123")).toBe(false);
  });
});