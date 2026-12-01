import { describe, expect, it } from "vitest";
import {
  clientsListUrlPath,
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
});