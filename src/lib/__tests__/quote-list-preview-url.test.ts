import { describe, expect, it } from "vitest";
import {
  closeQuoteListPreviewLocation,
  parseQuoteListPreviewId,
  QUOTE_LIST_PREVIEW_PARAM,
  quoteListPreviewUrlWithQuote,
  quoteListPreviewUrlWithoutQuote,
} from "@/lib/quote-list-preview-url";

describe("quote list preview URL (KAN-227)", () => {
  it("adds and removes preview query param", () => {
    expect(QUOTE_LIST_PREVIEW_PARAM).toBe("preview");
    expect(quoteListPreviewUrlWithQuote("/quotes?page=2", "q1")).toBe(
      "/quotes?page=2&preview=q1"
    );
    expect(quoteListPreviewUrlWithoutQuote("/quotes?page=2&preview=q1")).toBe(
      "/quotes?page=2"
    );
    expect(parseQuoteListPreviewId("?preview=quote-42&page=2")).toBe("quote-42");
    expect(parseQuoteListPreviewId("/quotes?page=2")).toBeNull();
    expect(closeQuoteListPreviewLocation("/quotes?preview=quote-42&page=2")).toBe(
      "/quotes?page=2"
    );
  });
});