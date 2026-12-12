import { describe, expect, it } from "vitest";
import { invoiceBalanceAfterProformaCredit } from "@/lib/accounting/proforma-invoice-credit";

describe("invoiceBalanceAfterProformaCredit", () => {
  it("marks issued invoice PAID when proforma was fully paid", () => {
    expect(invoiceBalanceAfterProformaCredit(11_800, 11_800, "ISSUED")).toEqual({
      balanceDue: 0,
      status: "PAID",
    });
  });

  it("marks issued invoice PARTIALLY_PAID when proforma had partial payment", () => {
    expect(invoiceBalanceAfterProformaCredit(10_000, 4_000, "ISSUED")).toEqual({
      balanceDue: 6_000,
      status: "PARTIALLY_PAID",
    });
  });

  it("keeps draft status while still storing credited balance due", () => {
    expect(invoiceBalanceAfterProformaCredit(11_800, 11_800, "DRAFT")).toEqual({
      balanceDue: 0,
      status: "DRAFT",
    });
  });
});