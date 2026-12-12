import { beforeEach, describe, expect, it, vi } from "vitest";

const txMock = {
  $queryRaw: vi.fn(),
  invoice: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  proformaInvoice: { findUnique: vi.fn(), update: vi.fn() },
  party: { findUniqueOrThrow: vi.fn() },
  payment: { findMany: vi.fn() },
  paymentAllocation: { upsert: vi.fn() },
  quote: { update: vi.fn() },
};

vi.mock("@/lib/prisma", () => ({
  prisma: {
    proformaInvoice: { findUniqueOrThrow: vi.fn() },
    invoice: { findFirst: vi.fn(), findMany: vi.fn() },
    quote: { findUniqueOrThrow: vi.fn() },
    $transaction: vi.fn(async (fn: (tx: typeof txMock) => unknown) => fn(txMock)),
  },
}));

vi.mock("@/lib/accounting/context", () => ({
  getDefaultOrgContext: vi.fn().mockResolvedValue({
    organisationId: "org",
    legalEntityId: "le",
    gstRegistrationId: "gst",
    stateCode: "27",
    tradeName: "Seller",
    gstin: "27AAAAA0000A1Z5",
    warehouseId: "wh-1",
  }),
}));

vi.mock("@/lib/accounting/fiscal", () => ({
  ensureOpenPeriod: vi.fn().mockResolvedValue({
    fiscalYearId: "fy",
    fiscalYearLabel: "2026-27",
  }),
}));

vi.mock("@/lib/accounting/document-series", () => ({
  allocateNextNumber: vi.fn().mockResolvedValue({ number: "INV0001" }),
}));

vi.mock("@/lib/accounting/audit", () => ({
  writeAuditEvent: vi.fn(),
}));

vi.mock("@/lib/accounting/inventory", () => ({
  recordStockMovement: vi.fn(),
}));

vi.mock("@/lib/accounting/journals", () => ({
  getAccountBySystemKey: vi.fn().mockResolvedValue({ id: "acct" }),
  postBalancedJournal: vi.fn(),
}));

vi.mock("@/lib/quotes-list-stats-cache", () => ({
  invalidateQuoteListCaches: vi.fn(),
}));

import { prisma } from "@/lib/prisma";
import { convertProformaToTaxInvoice } from "@/lib/accounting/invoices";
import { AccountingError } from "@/lib/accounting/errors";

describe("convertProformaToTaxInvoice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.proformaInvoice.findUniqueOrThrow).mockResolvedValue({
      id: "pf-1",
      quoteId: "quote-1",
      partyId: "party-1",
      placeOfSupplyCode: "27",
      status: "ISSUED",
      amountPaid: 11_800,
      total: 11_800,
      party: { gstin: "27AAAAA0000A1Z5" },
      lines: [
        {
          productId: "p1",
          description: "Camera",
          hsnCode: "8525",
          uqc: "NOS",
          quantity: 1,
          unitPrice: 10_000,
          taxRate: 18,
        },
      ],
    } as never);
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([]);
    vi.mocked(prisma.invoice.findFirst).mockResolvedValue(null);
    txMock.invoice.findMany.mockResolvedValue([]);
    txMock.invoice.findFirst.mockResolvedValue(null);
    txMock.party.findUniqueOrThrow.mockResolvedValue({
      id: "party-1",
      addresses: [],
    });
    txMock.invoice.create.mockImplementation(async ({ data }) => ({
      id: "inv-new",
      ...data,
      lines: [],
      party: { id: "party-1", gstin: "27AAAAA0000A1Z5" },
    }));
  });

  it("blocks duplicate tax invoice for the same proforma with 409", async () => {
    const existing = {
      id: "inv-existing",
      number: "INV0099",
      status: "ISSUED",
      createdAt: new Date("2026-01-01"),
      lines: [],
      party: {},
    };
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([existing] as never);

    await expect(convertProformaToTaxInvoice("pf-1", "user-1", { issue: false })).rejects.toMatchObject({
      code: "PROFORMA_ALREADY_CONVERTED",
      status: 409,
      details: { invoiceId: "inv-existing", invoiceNumber: "INV0099" },
    } satisfies Partial<AccountingError>);
  });

  it("sets draft balance due from proforma payment when creating invoice", async () => {
    const { invoice, created } = await convertProformaToTaxInvoice("pf-1", "user-1", {
      issue: false,
    });
    expect(created).toBe(true);
    expect(invoice.balanceDue).toBe(0);
  });
});