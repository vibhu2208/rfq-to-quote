import { describe, expect, it } from "vitest";
import { oneBasedListPageParamNeedsNormalize } from "@/lib/products-list-url";
import {
  listPageUrlSyncReady,
  oneBasedListPageUrlClamp,
} from "@/lib/use-sync-list-page-url";

describe("listPageUrlSyncReady", () => {
  it("waits for listReady so total=0 does not clamp to page 1 early", () => {
    expect(
      listPageUrlSyncReady({ pending: false, listReady: false })
    ).toBe(false);
    expect(listPageUrlSyncReady({ pending: false, listReady: true })).toBe(
      true
    );
  });

  it("waits while pending", () => {
    expect(
      listPageUrlSyncReady({ pending: true, listReady: true })
    ).toBe(false);
  });
});

describe("oneBasedListPageUrlClamp", () => {
  it("clamps high pages once total is known", () => {
    expect(oneBasedListPageUrlClamp(99, 1730, 50)).toBe(35);
    expect(oneBasedListPageUrlClamp(35, 1730, 50)).toBeNull();
  });
});

describe("oneBasedListPageParamNeedsNormalize", () => {
  it("detects invalid page query strings", () => {
    expect(oneBasedListPageParamNeedsNormalize("abc", 1)).toBe(true);
    expect(oneBasedListPageParamNeedsNormalize("2", 2)).toBe(false);
  });
});