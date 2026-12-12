import { beforeEach, describe, expect, it, vi } from "vitest";

const txMock = {
  invoice: {
    findUniqueOrThrow: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
  proformaInvoice: { findUnique: vi.fn() },
};

vi.mock("@/lib/prisma", () => ({
  prisma: {
    invoice: { findUniqueOrThrow: vi.fn() },
    $transaction: vi.fn(async (fn: (tx: typeof txMock) => unknown) => fn(txMock)),
  },
}));

vi.mock("@/lib/accounting/context", () => ({
  getDefaultOrgContext: vi.fn().mockResolvedValue({
    organisationId: "org",
    legalEntityId: "le",
    gstRegistrationId: "gst",
    stateCode: "27",
    warehouseId: "wh-1",
  }),
}));

vi.mock("@/lib/accounting/inventory", () => ({
  recordStockMovement: vi.fn(),
}));

vi.mock("@/lib/accounting/journals", () => ({
  getAccountBySystemKey: vi.fn().mockResolvedValue({ id: "acct" }),
  postBalancedJournal: vi.fn(),
}));

vi.mock("@/lib/accounting/audit", () => ({
  writeAuditEvent: vi.fn(),
}));

vi.mock("@/lib/accounting/proforma-invoice-credit", () => ({
  allocateProformaAdvancesToInvoice: vi.fn(),
  invoiceBalanceAfterProformaCredit: vi.fn().mockReturnValue({
    status: "ISSUED",
    balanceDue: 0,
  }),
}));

vi.mock("@/lib/quotes-list-stats-cache", () => ({
  invalidateQuoteListCaches: vi.fn(),
}));

import { prisma } from "@/lib/prisma";
import { issueTaxInvoice } from "@/lib/accounting/invoices";
import { AccountingError } from "@/lib/accounting/errors";

const draftInvoice = {
  id: "inv-draft",
  number: "INV0001",
  status: "DRAFT",
  proformaInvoiceId: "pf-1",
  partyId: "party-1",
  gstRegistrationId: "gst",
  issueDate: new Date("2026-01-15"),
  total: 11_800,
  taxAmount: 1_800,
  party: { id: "party-1", gstin: "27AAAAA0000A1Z5" },
  lines: [
    {
      id: "line-1",
      productId: null,
      product: null,
      quantity: 1,
    },
  ],
};

describe("issueTaxInvoice — proforma duplicate guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.invoice.findUniqueOrThrow).mockResolvedValue({
      ...draftInvoice,
      party: { gstin: "27AAAAA0000A1Z5" },
    } as never);
    txMock.invoice.findUniqueOrThrow.mockResolvedValue(draftInvoice as never);
    txMock.invoice.findMany.mockResolvedValue([]);
    txMock.invoice.update.mockResolvedValue({ ...draftInvoice, status: "ISSUED" } as never);
    txMock.proformaInvoice.findUnique.mockResolvedValue(null);
  });

  it("blocks issue when an ISSUED sibling exists for the same proforma", async () => {
    txMock.invoice.findMany.mockResolvedValue([
      {
        id: "inv-issued",
        number: "INV0002",
        status: "ISSUED",
        createdAt: new Date("2026-01-02"),
      },
    ]);

    await expect(issueTaxInvoice("inv-draft", "user-1", { skipStock: true })).rejects.toMatchObject({
      code: "PROFORMA_ALREADY_INVOICED",
      status: 409,
      details: { invoiceId: "inv-issued", invoiceNumber: "INV0002" },
    } satisfies Partial<AccountingError>);

    expect(txMock.invoice.update).not.toHaveBeenCalled();
  });

  it("blocks issue when a PAID sibling exists", async () => {
    txMock.invoice.findMany.mockResolvedValue([
      {
        id: "inv-paid",
        number: "INV0003",
        status: "PAID",
        createdAt: new Date("2026-01-02"),
      },
    ]);

    await expect(issueTaxInvoice("inv-draft", "user-1", { skipStock: true })).rejects.toMatchObject({
      code: "PROFORMA_ALREADY_INVOICED",
      status: 409,
    });
  });

  it("allows issue when the only sibling is CANCELLED", async () => {
    txMock.invoice.findMany.mockResolvedValue([
      {
        id: "inv-cancelled",
        number: "INV0099",
        status: "CANCELLED",
        createdAt: new Date("2026-01-01"),
      },
    ]);

    await expect(issueTaxInvoice("inv-draft", "user-1", { skipStock: true })).resolves.toBeTruthy();
    expect(txMock.invoice.update).toHaveBeenCalled();
  });

  it("allows issue when no sibling invoices exist", async () => {
    txMock.invoice.findMany.mockResolvedValue([]);

    await expect(issueTaxInvoice("inv-draft", "user-1", { skipStock: true })).resolves.toBeTruthy();
    expect(txMock.invoice.update).toHaveBeenCalled();
  });

  it("allows issue when the only sibling is another DRAFT", async () => {
    txMock.invoice.findMany.mockResolvedValue([
      {
        id: "inv-other-draft",
        number: "INV0098",
        status: "DRAFT",
        createdAt: new Date("2026-01-01"),
      },
    ]);

    await expect(issueTaxInvoice("inv-draft", "user-1", { skipStock: true })).resolves.toBeTruthy();
    expect(txMock.invoice.update).toHaveBeenCalled();
  });
});