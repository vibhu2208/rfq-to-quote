import { describe, expect, it } from "vitest";
import {
  canonicalListSearch,
  resolveListSearchParamsEcho,
} from "@/lib/list-search-params-sync";

describe("canonicalListSearch", () => {
  it("sorts keys for stable comparison", () => {
    expect(canonicalListSearch("page=2&q=acme")).toBe("page=2&q=acme");
    expect(canonicalListSearch("q=acme&page=2")).toBe("page=2&q=acme");
  });

  it("normalizes empty search", () => {
    expect(canonicalListSearch("")).toBe("");
    expect(canonicalListSearch("?")).toBe("");
  });
});

describe("resolveListSearchParamsEcho", () => {
  it("acks when the router caught up with our pending replace", () => {
    expect(
      resolveListSearchParamsEcho({
        incomingSearch: "q=acme",
        lastWrittenSearch: "",
        pendingWrittenSearch: "q=acme",
        committedSearch: "q=acme",
        queryDebounceActive: false,
      })
    ).toBe("ack_own");
  });

  it("applies external navigation when the URL clears but state is still filtered", () => {
    expect(
      resolveListSearchParamsEcho({
        incomingSearch: "",
        lastWrittenSearch: "q=QA+GST",
        pendingWrittenSearch: null,
        committedSearch: "q=QA+GST",
        queryDebounceActive: false,
      })
    ).toBe("apply_external");
  });

  it("does not apply external while query debounce is active", () => {
    expect(
      resolveListSearchParamsEcho({
        incomingSearch: "",
        lastWrittenSearch: "q=old",
        pendingWrittenSearch: null,
        committedSearch: "q=old",
        queryDebounceActive: true,
      })
    ).toBe("idle");
  });

  it("idles while the address bar still matches committed filters", () => {
    expect(
      resolveListSearchParamsEcho({
        incomingSearch: "q=steady",
        lastWrittenSearch: "q=steady",
        pendingWrittenSearch: null,
        committedSearch: "q=steady",
        queryDebounceActive: false,
      })
    ).toBe("idle");
  });

  it("idles while a pending write has not landed yet and the bar is unchanged", () => {
    expect(
      resolveListSearchParamsEcho({
        incomingSearch: "q=before",
        lastWrittenSearch: "q=before",
        pendingWrittenSearch: "q=after",
        committedSearch: "q=after",
        queryDebounceActive: false,
      })
    ).toBe("idle");
  });

  it("does not clobber typing when committed matches incoming but debounce is active", () => {
    expect(
      resolveListSearchParamsEcho({
        incomingSearch: "q=acme",
        lastWrittenSearch: "q=acme",
        pendingWrittenSearch: null,
        committedSearch: "q=acme",
        queryDebounceActive: true,
      })
    ).toBe("idle");
  });
});