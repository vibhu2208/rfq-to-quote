import { describe, expect, it } from "vitest";
import { formatGstWorkflowPaymentRule } from "@/lib/accounting/gst-workflow-labels";

describe("formatGstWorkflowPaymentRule", () => {
  it("maps the payment unlock token to plain language", () => {
    expect(formatGstWorkflowPaymentRule("any_positive_payment_unlocks_conversion")).toBe(
      "any recorded payment unlocks conversion"
    );
  });

  it("falls back to spaced words for unknown tokens", () => {
    expect(formatGstWorkflowPaymentRule("some_other_rule")).toBe("some other rule");
  });
});