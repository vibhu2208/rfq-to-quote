import { describe, expect, it } from "vitest";
import {
  resolveInvoiceLedgerDisplay,
  sumOutstandingInvoiceBalances,
} from "@/lib/accounting/invoice-ledger-balance";

describe("resolveInvoiceLedgerDisplay", () => {
  it("lowers stale balance when proforma was fully paid", () => {
    const row = resolveInvoiceLedgerDisplay(
      {
        total: 11_800,
        balanceDue: 11_800,
        status: "ISSUED",
        proformaInvoiceId: "pf-1",
      },
      { amountPaid: 11_800 }
    );
    expect(row.balanceDue).toBe(0);
    expect(row.status).toBe("PAID");
  });

  it("leaves DRAFT status and balance unchanged even when proforma is paid", () => {
    const row = resolveInvoiceLedgerDisplay(
      {
        total: 11_800,
        balanceDue: 11_800,
        status: "DRAFT",
        proformaInvoiceId: "pf-1",
      },
      { amountPaid: 11_800 }
    );
    expect(row.balanceDue).toBe(11_800);
    expect(row.status).toBe("DRAFT");
  });

  it("leaves CANCELLED invoices unchanged", () => {
    const row = resolveInvoiceLedgerDisplay(
      {
        total: 10_000,
        balanceDue: 10_000,
        status: "CANCELLED",
        proformaInvoiceId: "pf-1",
      },
      { amountPaid: 10_000 }
    );
    expect(row.balanceDue).toBe(10_000);
    expect(row.status).toBe("CANCELLED");
  });

  it("keeps stored balance when additional receipts reduced it further", () => {
    const row = resolveInvoiceLedgerDisplay(
      {
        total: 10_000,
        balanceDue: 3_000,
        status: "PARTIALLY_PAID",
        proformaInvoiceId: "pf-2",
      },
      { amountPaid: 4_000 }
    );
    expect(row.balanceDue).toBe(3_000);
    expect(row.status).toBe("PARTIALLY_PAID");
  });
});

describe("sumOutstandingInvoiceBalances", () => {
  it("ignores paid rows and sums issued balances", () => {
    expect(
      sumOutstandingInvoiceBalances([
        { balanceDue: 0, status: "PAID" },
        { balanceDue: 1_500, status: "ISSUED" },
        { balanceDue: 500, status: "PARTIALLY_PAID" },
      ])
    ).toBe(2_000);
  });
});