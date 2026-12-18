import { describe, expect, it } from "vitest";
import {
  applyProductsActiveFilterToSearchParams,
  buildProductsListCommittedSearch,
  clampOneBasedListPage,
  oneBasedListPageParamNeedsNormalize,
  oneBasedListPageSlice,
  parseProductsActiveFilterParam,
  parseProductsListUrlState,
  parseProductsPageParam,
  shouldResetProductsPageOnSearch,
} from "@/lib/products-list-url";

describe("products list url", () => {
  it("KAN-144: reads page from search params without coercion to 1", () => {
    expect(parseProductsPageParam("2")).toBe(2);
    expect(parseProductsPageParam(null)).toBe(1);
    expect(parseProductsPageParam("0")).toBe(1);
  });

  it("only resets pagination when debounced search actually changes", () => {
    expect(shouldResetProductsPageOnSearch("", "")).toBe(false);
    expect(shouldResetProductsPageOnSearch("", "cable")).toBe(true);
    expect(shouldResetProductsPageOnSearch("cable", "cable")).toBe(false);
  });

  it("clamps out-of-range pages (e.g. page 99 on 1730 rows / 50 per page)", () => {
    expect(clampOneBasedListPage(99, 1730, 50)).toBe(35);
    expect(oneBasedListPageSlice({ page: 99, total: 1730, pageSize: 50 })).toEqual({
      page: 35,
      totalPages: 35,
      from: 1701,
      to: 1730,
    });
  });

  it("flags invalid or non-canonical page query values for cleanup", () => {
    expect(oneBasedListPageParamNeedsNormalize(null)).toBe(false);
    expect(oneBasedListPageParamNeedsNormalize("")).toBe(false);
    expect(oneBasedListPageParamNeedsNormalize("abc")).toBe(true);
    expect(oneBasedListPageParamNeedsNormalize("0")).toBe(true);
    expect(oneBasedListPageParamNeedsNormalize("-5")).toBe(true);
    expect(oneBasedListPageParamNeedsNormalize("1")).toBe(true);
    expect(oneBasedListPageParamNeedsNormalize("2.7")).toBe(true);
    expect(oneBasedListPageParamNeedsNormalize("2")).toBe(false);
  });

  it("never reports from greater than total for empty lists", () => {
    expect(oneBasedListPageSlice({ page: 99, total: 0, pageSize: 50 })).toEqual({
      page: 1,
      totalPages: 1,
      from: 0,
      to: 0,
    });
  });

  it("parses and serializes products active filter query param", () => {
    expect(parseProductsActiveFilterParam("true")).toBe("true");
    expect(parseProductsActiveFilterParam("false")).toBe("false");
    expect(parseProductsActiveFilterParam(null)).toBe("all");
    expect(parseProductsActiveFilterParam("yes")).toBe("all");

    const params = new URLSearchParams("q=cable&page=2&category=x");
    applyProductsActiveFilterToSearchParams(params, "true");
    expect(params.get("active")).toBe("true");
    expect(params.get("q")).toBe("cable");
    applyProductsActiveFilterToSearchParams(params, "all");
    expect(params.has("active")).toBe(false);

    expect(
      parseProductsListUrlState(new URLSearchParams("active=false&q=wire"))
    ).toEqual({ q: "wire", active: "false" });

    expect(
      buildProductsListCommittedSearch({ q: "a", page: 2, active: "true" })
    ).toBe("q=a&active=true&page=2");
    expect(buildProductsListCommittedSearch({ q: "", page: 1, active: "all" })).toBe(
      ""
    );
  });

  it("re-applies active filter when debounced search clears q so stale active= is not kept", () => {
    const params = new URLSearchParams("active=false&q=switch");
    params.delete("q");
    params.delete("page");
    applyProductsActiveFilterToSearchParams(params, "all");
    expect(params.toString()).toBe("");
    expect(buildProductsListCommittedSearch({ q: "", page: 1, active: "all" })).toBe(
      ""
    );
  });
});