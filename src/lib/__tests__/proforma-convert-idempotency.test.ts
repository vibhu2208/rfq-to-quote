import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    proformaInvoice: { findUniqueOrThrow: vi.fn() },
    invoice: { findFirst: vi.fn(), findMany: vi.fn() },
    $transaction: vi.fn(),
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
    warehouseId: "wh",
  }),
}));

vi.mock("@/lib/accounting/fiscal", () => ({
  ensureOpenPeriod: vi.fn(),
}));

import { prisma } from "@/lib/prisma";
import { convertProformaToTaxInvoice } from "@/lib/accounting/invoices";

const proformaFixture = {
  id: "pf-1",
  partyId: "party-1",
  quoteId: null,
  status: "ISSUED",
  placeOfSupplyCode: "27",
  amountPaid: 100,
  lines: [],
  party: { gstin: "27BBBBB0000B1Z5" },
};

describe("convertProformaToTaxInvoice idempotency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.proformaInvoice.findUniqueOrThrow).mockResolvedValue(proformaFixture as never);
  });

  it("rejects a second conversion with 409 and existing invoice details", async () => {
    const existing = {
      id: "inv-existing",
      number: "INV0003",
      status: "ISSUED",
      lines: [],
      party: {},
    };
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([existing] as never);
    vi.mocked(prisma.invoice.findFirst).mockResolvedValue(null);

    await expect(convertProformaToTaxInvoice("pf-1", "user-1")).rejects.toMatchObject({
      code: "PROFORMA_ALREADY_CONVERTED",
      status: 409,
      details: { invoiceId: "inv-existing", invoiceNumber: "INV0003" },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});