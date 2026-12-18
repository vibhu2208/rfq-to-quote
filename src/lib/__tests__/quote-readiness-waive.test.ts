import { describe, expect, it } from "vitest";
import {
  collectReadinessGaps,
  isNonWaivableReadinessGap,
  waiveableReadinessGaps,
} from "@/lib/quote-readiness";

describe("readiness waiver rules", () => {
  it("marks invalid validity, buyer fields, and matching GSTIN as non-waivable", () => {
    const gaps = collectReadinessGaps({
      buyerCompany: "",
      buyerAddress: "",
      buyerState: "",
      buyerGstin: "09AAAAA0000A1Z5",
      sellerGstin: "09AAAAA0000A1Z5",
      validity: "-5 days",
      lines: [{ name: "Item", unitPrice: 0, hsnCode: "8517" }],
    });
    const requiredIds = gaps
      .filter((g) => isNonWaivableReadinessGap(g))
      .map((g) => g.id);
    expect(requiredIds).toContain("validity-invalid");
    expect(requiredIds).not.toContain("validity");
    expect(requiredIds).toContain("buyer-company-name");
    expect(requiredIds).toContain("buyer-address");
    expect(requiredIds).toContain("buyer-state");
    expect(requiredIds).toContain("buyer-gstin-matches-seller");

    const waiveable = waiveableReadinessGaps(gaps).map((g) => g.id);
    expect(waiveable).toContain("price-0");
    expect(waiveable).not.toContain("validity-invalid");
  });
});