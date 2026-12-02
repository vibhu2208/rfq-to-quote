/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  QUOTE_UNLOAD_SAVE_MARKER_KEY,
  QUOTE_UNLOAD_SAVE_MAX_AGE_MS,
  clearQuoteUnloadSaveMarker,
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
    const ts = Date.now();
    writeQuoteUnloadSaveMarker({
      quoteId: "q1",
      ts,
    });
    const read = readQuoteUnloadSaveMarker("q1");
    expect(read?.quoteId).toBe("q1");
    expect(read?.ts).toBe(ts);
  });

  it("ignores stale markers", () => {
    const staleTs = Date.now() - QUOTE_UNLOAD_SAVE_MAX_AGE_MS - 1;
    sessionStorage.setItem(
      QUOTE_UNLOAD_SAVE_MARKER_KEY,
      JSON.stringify({
        quoteId: "q1",
        ts: staleTs,
      })
    );
    expect(readQuoteUnloadSaveMarker("q1")).toBeNull();
  });

  it("clear removes the marker", () => {
    writeQuoteUnloadSaveMarker({
      quoteId: "q1",
      ts: Date.now(),
    });
    clearQuoteUnloadSaveMarker();
    expect(sessionStorage.getItem(QUOTE_UNLOAD_SAVE_MARKER_KEY)).toBeNull();
  });
});