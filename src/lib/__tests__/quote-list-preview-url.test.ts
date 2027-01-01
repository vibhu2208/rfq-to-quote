import { describe, expect, it } from "vitest";
import {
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
  });
});