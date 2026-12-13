import { describe, expect, it } from "vitest";
import { INVOICE_LIST_STATUS_FILTERS } from "@/lib/billing-list-filter";
import {
  billingListStatusUrlNeedsNormalize,
  parseBillingListStatusParam,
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
});