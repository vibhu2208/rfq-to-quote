import { describe, expect, it } from "vitest";
import {
  buildClientsListCommittedSearch,
  clientsListUrlPath,
  parseClientsListUrlState,
  parseClientsPageParam,
  shouldResetClientsPageOnSearch,
} from "@/lib/clients-list-url";

describe("clients list url", () => {
  it("reads page from search params", () => {
    expect(parseClientsPageParam("3")).toBe(3);
    expect(parseClientsPageParam(null)).toBe(1);
  });

  it("builds clients path", () => {
    const params = new URLSearchParams("q=acme&page=2");
    expect(clientsListUrlPath(params)).toBe("/clients?q=acme&page=2");
  });

  it("resets pagination when search changes", () => {
    expect(shouldResetClientsPageOnSearch("old", "new")).toBe(true);
    expect(shouldResetClientsPageOnSearch("same", "same")).toBe(false);
  });

  it("round-trips list url state for committed search", () => {
    const params = new URLSearchParams("q=acme&type=RET&type=ignored");
    params.set("type", "RET");
    const parsed = parseClientsListUrlState(params);
    expect(parsed.q).toBe("acme");
    expect(
      buildClientsListCommittedSearch({
        q: parsed.q,
        type: parsed.type,
        gst: "",
        vendor: "",
        page: 1,
      })
    ).toBe("q=acme&type=RET");
  });
});