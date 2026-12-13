import { describe, expect, it } from "vitest";
import { INVOICE_LIST_STATUS_FILTERS } from "@/lib/billing-list-filter";
import {
  billingListStatusUrlNeedsNormalize,
  buildBillingListCommittedSearch,
  mergeBillingListUrlParams,
  parseBillingListStatusParam,
  parseBillingListUrlState,
} from "@/lib/billing-list-url";

describe("billing list status URL", () => {
  it("parses valid filters and falls back to ALL", () => {
    expect(parseBillingListStatusParam("ISSUED", INVOICE_LIST_STATUS_FILTERS)).toBe(
      "ISSUED"
    );
    expect(parseBillingListStatusParam("issued", INVOICE_LIST_STATUS_FILTERS)).toBe(
      "ISSUED"
    );
    expect(parseBillingListStatusParam("INVALID", INVOICE_LIST_STATUS_FILTERS)).toBe(
      "ALL"
    );
  });

  it("flags invalid status query values for URL cleanup", () => {
    expect(
      billingListStatusUrlNeedsNormalize("INVALID", INVOICE_LIST_STATUS_FILTERS)
    ).toBe(true);
    expect(billingListStatusUrlNeedsNormalize("issued", INVOICE_LIST_STATUS_FILTERS)).toBe(
      true
    );
    expect(billingListStatusUrlNeedsNormalize("ISSUED", INVOICE_LIST_STATUS_FILTERS)).toBe(
      false
    );
    expect(billingListStatusUrlNeedsNormalize(null, INVOICE_LIST_STATUS_FILTERS)).toBe(
      false
    );
  });

  it("builds committed search with q, status, and bare path when cleared", () => {
    expect(
      buildBillingListCommittedSearch({ q: "acme", status: "ISSUED" })
    ).toBe("q=acme&status=ISSUED");
    expect(buildBillingListCommittedSearch({ q: "", status: "ALL" })).toBe("");
    expect(buildBillingListCommittedSearch({ q: "  wire ", status: "ALL" })).toBe(
      "q=wire"
    );
    expect(
      parseBillingListUrlState(
        new URLSearchParams("q=abc&status=PAID"),
        INVOICE_LIST_STATUS_FILTERS
      )
    ).toEqual({ q: "abc", status: "PAID" });
  });

  it("merges q and status into existing params", () => {
    const base = new URLSearchParams("foo=bar&q=keep");
    expect(
      mergeBillingListUrlParams(base, { q: "search", status: "ISSUED" }).toString()
    ).toBe("foo=bar&q=search&status=ISSUED");
    expect(
      mergeBillingListUrlParams(new URLSearchParams("status=DRAFT"), {
        q: "",
        status: "ALL",
      }).toString()
    ).toBe("");
    expect(
      mergeBillingListUrlParams(new URLSearchParams("q=abc"), {
        q: "abc",
        status: "PAID",
      }).toString()
    ).toBe("q=abc&status=PAID");
  });
});