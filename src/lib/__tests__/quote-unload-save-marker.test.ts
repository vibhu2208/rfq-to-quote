/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  QUOTE_UNLOAD_SAVE_MARKER_KEY,
  QUOTE_UNLOAD_SAVE_MAX_AGE_MS,
  clearQuoteUnloadSaveMarker,
  parseValidatedUnloadSavePayload,
  readQuoteUnloadSaveMarker,
  writeQuoteUnloadSaveMarker,
} from "@/lib/quote-unload-save-marker";

describe("quote unload save marker", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it("round-trips a fresh marker for the same quote", () => {
    writeQuoteUnloadSaveMarker({
      quoteId: "q1",
      payloadJson: '{"lineItems":[{"discountPercent":8}]}',
      ts: Date.now(),
    });
    const read = readQuoteUnloadSaveMarker("q1");
    expect(read?.payloadJson).toContain("discountPercent");
  });

  it("ignores stale markers", () => {
    const staleTs = Date.now() - QUOTE_UNLOAD_SAVE_MAX_AGE_MS - 1;
    sessionStorage.setItem(
      QUOTE_UNLOAD_SAVE_MARKER_KEY,
      JSON.stringify({
        quoteId: "q1",
        payloadJson: "{}",
        ts: staleTs,
      })
    );
    expect(readQuoteUnloadSaveMarker("q1")).toBeNull();
  });

  it("parseValidatedUnloadSavePayload requires a lineItems array", () => {
    expect(parseValidatedUnloadSavePayload('{"quoteName":"x"}')).toBeNull();
    expect(
      parseValidatedUnloadSavePayload('{"lineItems":[{"discountPercent":1}]}')
    ).toEqual({ lineItems: [{ discountPercent: 1 }] });
    expect(parseValidatedUnloadSavePayload("{")).toBeNull();
  });

  it("clear removes the marker", () => {
    writeQuoteUnloadSaveMarker({
      quoteId: "q1",
      payloadJson: "{}",
      ts: Date.now(),
    });
    clearQuoteUnloadSaveMarker();
    expect(sessionStorage.getItem(QUOTE_UNLOAD_SAVE_MARKER_KEY)).toBeNull();
  });
});