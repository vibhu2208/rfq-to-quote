import { describe, expect, it } from "vitest";
import {
  countOpenInvoices,
  isOpenInvoiceForDashboard,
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

describe("countOpenInvoices / isOpenInvoiceForDashboard", () => {
  it("does not count draft, cancelled, or paid invoices", () => {
    const rows = [
      { total: 100, balanceDue: 100, status: "DRAFT" },
      { total: 100, balanceDue: 100, status: "CANCELLED" },
      { total: 100, balanceDue: 0, status: "PAID" },
    ];
    expect(countOpenInvoices(rows)).toBe(0);
    expect(isOpenInvoiceForDashboard(rows[0]!)).toBe(false);
    expect(isOpenInvoiceForDashboard(rows[1]!)).toBe(false);
    expect(isOpenInvoiceForDashboard(rows[2]!)).toBe(false);
  });

  it("counts issued invoice with balance and no proforma payment", () => {
    const row = {
      total: 11_800,
      balanceDue: 11_800,
      status: "ISSUED",
    };
    expect(isOpenInvoiceForDashboard(row)).toBe(true);
    expect(countOpenInvoices([row])).toBe(1);
  });

  it("does not count issued invoice fully paid via linked proforma", () => {
    const row = {
      total: 11_800,
      balanceDue: 11_800,
      status: "ISSUED",
      proformaInvoiceId: "pf-1",
      proformaInvoice: { amountPaid: 11_800 },
    };
    expect(isOpenInvoiceForDashboard(row, row.proformaInvoice)).toBe(false);
    expect(countOpenInvoices([row])).toBe(0);
  });

  it("counts partially paid invoice when ledger balance remains after proforma", () => {
    const row = {
      total: 10_000,
      balanceDue: 6_000,
      status: "PARTIALLY_PAID",
      proformaInvoiceId: "pf-2",
      proformaInvoice: { amountPaid: 4_000 },
    };
    expect(isOpenInvoiceForDashboard(row, row.proformaInvoice)).toBe(true);
    expect(countOpenInvoices([row])).toBe(1);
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