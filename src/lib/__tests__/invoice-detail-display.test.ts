import { describe, expect, it } from "vitest";
import {
  buildInvoicePaymentHistoryWithProforma,
  invoiceCancelActionBlocked,
  invoiceCancelActionBlockTitle,
  invoiceEinvoiceActionBlocked,
  invoiceEinvoiceActionBlockTitle,
  invoiceGrandTotalInWords,
  invoiceTaxTotalRows,
  quoteCreateProformaBlocked,
  quoteHeaderDisplayStatus,
  resolveInvoiceBuyerDisplay,
  showInvoiceClientGstinInActions,
  sumInvoiceLineGstTotals,
} from "@/lib/invoice-detail-display";

describe("showInvoiceClientGstinInActions", () => {
  it("hides duplicate Client GSTIN when header already shows the same buyer GSTIN", () => {
    expect(
      showInvoiceClientGstinInActions({
        headerBuyerGstin: "29AABCU9603R1ZX",
        needsGstinGate: false,
        partyGstin: "29AABCU9603R1ZX",
      })
    ).toBe(false);
  });

  it("shows Client GSTIN when header has no buyer GSTIN", () => {
    expect(
      showInvoiceClientGstinInActions({
        headerBuyerGstin: null,
        needsGstinGate: false,
        partyGstin: "29AABCU9603R1ZX",
      })
    ).toBe(true);
  });

  it("hides both gate and client line when GSTIN gate is active", () => {
    expect(
      showInvoiceClientGstinInActions({
        headerBuyerGstin: null,
        needsGstinGate: true,
        partyGstin: "29AABCU9603R1ZX",
      })
    ).toBe(false);
  });
});

describe("sumInvoiceLineGstTotals", () => {
  it("sums CGST, SGST, and IGST from lines", () => {
    expect(
      sumInvoiceLineGstTotals([
        { cgstAmount: 90, sgstAmount: 90, igstAmount: 0 },
        { cgstAmount: 45, sgstAmount: 45, igstAmount: 0 },
      ])
    ).toEqual({ cgstAmount: 135, sgstAmount: 135, igstAmount: 0 });
  });
});

describe("invoiceTaxTotalRows", () => {
  it("shows CGST and SGST for intra-state", () => {
    const rows = invoiceTaxTotalRows({
      cgstAmount: 100,
      sgstAmount: 100,
      igstAmount: 0,
    });
    expect(rows).toEqual([
      { label: "CGST", amount: 100 },
      { label: "SGST", amount: 100 },
    ]);
  });

  it("shows IGST for inter-state", () => {
    const rows = invoiceTaxTotalRows({
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 180,
    });
    expect(rows).toEqual([{ label: "IGST", amount: 180 }]);
  });

  it("falls back to generic Tax when line split is missing", () => {
    expect(
      invoiceTaxTotalRows({ cgstAmount: 0, sgstAmount: 0, igstAmount: 0 }, 118)
    ).toEqual([{ label: "Tax", amount: 118 }]);
  });
});

describe("resolveInvoiceBuyerDisplay", () => {
  it("derives state name from place of supply code and buyer GSTIN from party", () => {
    const buyer = resolveInvoiceBuyerDisplay({
      placeOfSupplyCode: "27",
      party: { gstin: "27AABCU9603R1ZM", legalName: "Acme" },
      billingSnapshot: null,
      immutableSnapshot: null,
    });
    expect(buyer.stateName).toBe("Maharashtra");
    expect(buyer.placeOfSupplyCode).toBe("27");
    expect(buyer.gstin).toBe("27AABCU9603R1ZM");
  });

  it("prefers snapshot buyer GSTIN and state", () => {
    const buyer = resolveInvoiceBuyerDisplay({
      placeOfSupplyCode: "27",
      party: { gstin: null, legalName: "Acme" },
      immutableSnapshot: {
        buyer: { gstin: "29AABCU9603R1ZX", state: "Karnataka", placeOfSupplyCode: "29" },
      },
    });
    expect(buyer.gstin).toBe("29AABCU9603R1ZX");
    expect(buyer.stateName).toBe("Karnataka");
    expect(buyer.placeOfSupplyCode).toBe("29");
  });
});

describe("invoiceGrandTotalInWords", () => {
  it("formats INR grand total", () => {
    expect(invoiceGrandTotalInWords(12_345)).toBe(
      "Rupees Twelve Thousand Three Hundred Forty Five Only"
    );
  });
});

describe("paid-invoice action guards", () => {
  it("blocks cancel and e-invoice on PAID ledger status", () => {
    expect(invoiceCancelActionBlocked("PAID")).toBe(true);
    expect(invoiceEinvoiceActionBlocked("PAID")).toBe(true);
    expect(invoiceCancelActionBlockTitle("PAID")).toMatch(/paid/i);
    expect(invoiceEinvoiceActionBlockTitle("PAID")).toMatch(/paid/i);
  });

  it("allows cancel and e-invoice on issued unpaid status", () => {
    expect(invoiceCancelActionBlocked("ISSUED")).toBe(false);
    expect(invoiceEinvoiceActionBlocked("ISSUED")).toBe(false);
  });

  it("blocks cancel on partially paid", () => {
    expect(invoiceCancelActionBlocked("PARTIALLY_PAID")).toBe(true);
    expect(invoiceEinvoiceActionBlocked("PARTIALLY_PAID")).toBe(false);
  });
});

describe("quoteCreateProformaBlocked", () => {
  it("blocks when a paid tax invoice exists for the quote", () => {
    const result = quoteCreateProformaBlocked({
      proformaInvoices: [
        {
          amountPaid: 11_800,
          invoices: [
            {
              status: "ISSUED",
              total: 11_800,
              balanceDue: 0,
              proformaInvoiceId: "pf-1",
            },
          ],
        },
      ],
    });
    expect(result.blocked).toBe(true);
    expect(result.title).toMatch(/paid tax invoice/i);
  });

  it("allows when invoice remains unpaid", () => {
    expect(
      quoteCreateProformaBlocked({
        proformaInvoices: [
          {
            amountPaid: 0,
            invoices: [{ status: "ISSUED", total: 11_800, balanceDue: 11_800 }],
          },
        ],
      }).blocked
    ).toBe(false);
  });
});

describe("buildInvoicePaymentHistoryWithProforma", () => {
  it("synthesizes a proforma advance row when ledger is paid and allocations are empty", () => {
    const rows = buildInvoicePaymentHistoryWithProforma([], {
      ledgerStatus: "PAID",
      proforma: {
        id: "pf-1",
        number: "PF-2026-001",
        amountPaid: 5000,
        updatedAt: new Date("2026-01-01T10:00:00Z"),
      },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.method).toBe("Proforma advance");
    expect(rows[0]?.reference).toBe("PF-2026-001");
    expect(rows[0]?.amount).toBe(5000);
  });
});

describe("quoteHeaderDisplayStatus", () => {
  it("returns PAYMENT_RECEIVED when a linked tax invoice is ledger-paid", () => {
    expect(
      quoteHeaderDisplayStatus("INVOICE_GENERATED", [
        {
          amountPaid: 11_800,
          invoices: [
            {
              status: "ISSUED",
              total: 11_800,
              balanceDue: 0,
              proformaInvoiceId: "pf-1",
            },
          ],
        },
      ])
    ).toBe("PAYMENT_RECEIVED");
  });

  it("keeps stored status when invoice is not paid", () => {
    expect(
      quoteHeaderDisplayStatus("SENT", [
        {
          amountPaid: 0,
          invoices: [{ status: "ISSUED", total: 100, balanceDue: 100 }],
        },
      ])
    ).toBe("SENT");
  });
});