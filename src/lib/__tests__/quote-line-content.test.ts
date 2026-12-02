import { describe, expect, it } from "vitest";
import {
  filterPlaceholderQuoteLines,
  quoteLineHasContent,
} from "@/lib/quote-line-content";

describe("quoteLineHasContent", () => {
  it("treats blank alias and description as empty", () => {
    expect(quoteLineHasContent({ aliasName: "", description: "" })).toBe(false);
    expect(quoteLineHasContent({ aliasName: "  ", description: undefined })).toBe(false);
  });

  it("keeps named lines at zero price", () => {
    expect(quoteLineHasContent({ aliasName: "RJ-45", description: "" })).toBe(true);
    expect(quoteLineHasContent({ aliasName: "", description: "Cable tray" })).toBe(true);
  });
});

describe("filterPlaceholderQuoteLines", () => {
  it("drops placeholder rows but keeps zero-priced catalog lines", () => {
    const lines = [
      { aliasName: "", description: "", qty: 1, unitPrice: 0 },
      { aliasName: "Switch", description: "", qty: 2, unitPrice: 0 },
      { aliasName: "", description: "", qty: 1, unitPrice: 100 },
    ];
    const kept = filterPlaceholderQuoteLines(lines);
    expect(kept).toHaveLength(1);
    expect(kept[0].aliasName).toBe("Switch");
  });
});