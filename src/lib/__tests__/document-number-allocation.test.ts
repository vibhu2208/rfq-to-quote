import { describe, expect, it } from "vitest";
import { parseDocumentSequence } from "@/lib/accounting/documents";

describe("parseDocumentSequence", () => {
  it("parses standard PI numbers", () => {
    expect(parseDocumentSequence("PI0001", "PI")).toBe(1n);
    expect(parseDocumentSequence("PI0004", "PI")).toBe(4n);
    expect(parseDocumentSequence("PI0010", "PI")).toBe(10n);
  });

  it("parses INV numbers with suffix", () => {
    expect(parseDocumentSequence("INV0002-FY", "INV", "-FY")).toBe(2n);
  });

  it("returns null for mismatched prefix or non-numeric body", () => {
    expect(parseDocumentSequence("XX0001", "PI")).toBeNull();
    expect(parseDocumentSequence("DRAFT-INV0001", "INV")).toBeNull();
  });
});