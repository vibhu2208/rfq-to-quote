import { describe, expect, it } from "vitest";
import { parseVendorsPageParam, vendorsListUrlPath } from "@/lib/vendors-list-url";

describe("vendorsListUrlPath", () => {
  it("builds path with page and query", () => {
    const params = new URLSearchParams({ q: "acme", page: "2" });
    expect(vendorsListUrlPath(params)).toBe("/vendors?q=acme&page=2");
  });

  it("parses page param", () => {
    expect(parseVendorsPageParam("3")).toBe(3);
    expect(parseVendorsPageParam(null)).toBe(1);
  });
});