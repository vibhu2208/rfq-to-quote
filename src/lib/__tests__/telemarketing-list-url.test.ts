import { describe, expect, it } from "vitest";
import {
  buildTelemarketingListCommittedSearch,
  patchTelemarketingListUrlPage,
  telemarketingPageFromSearchParams,
} from "@/lib/telemarketing/list-url";

describe("telemarketing list url page", () => {
  it("reads 1-based page from search params", () => {
    const params = new URLSearchParams("page=35");
    expect(telemarketingPageFromSearchParams(params)).toBe(35);
  });

  it("patches page into the query string", () => {
    const params = new URLSearchParams("q=test&page=999");
    patchTelemarketingListUrlPage(params, 61);
    expect(params.get("page")).toBe("61");
    patchTelemarketingListUrlPage(params, 1);
    expect(params.has("page")).toBe(false);
  });

  it("falls back invalid or non-positive ?page= to page 1", () => {
    expect(
      telemarketingPageFromSearchParams(new URLSearchParams("page=-3"))
    ).toBe(1);
    expect(
      telemarketingPageFromSearchParams(new URLSearchParams("page=abc"))
    ).toBe(1);
    expect(telemarketingPageFromSearchParams(new URLSearchParams())).toBe(1);
  });

  it("buildCommittedSearch omits page=1 and keeps q", () => {
    expect(
      buildTelemarketingListCommittedSearch({ q: " acme ", page: 1 })
    ).toBe("q=acme");
    expect(buildTelemarketingListCommittedSearch({ q: "", page: 3 })).toBe(
      "page=3"
    );
  });
});