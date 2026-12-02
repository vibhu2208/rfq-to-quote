import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    proformaInvoice: { findUniqueOrThrow: vi.fn() },
    invoice: { findFirst: vi.fn() },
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

  it("returns the existing active invoice instead of creating another", async () => {
    const existing = {
      id: "inv-existing",
      number: "INV0003",
      status: "ISSUED",
      lines: [],
      party: {},
    };
    vi.mocked(prisma.invoice.findFirst).mockResolvedValue(existing as never);

    const result = await convertProformaToTaxInvoice("pf-1", "user-1");

    expect(result.created).toBe(false);
    expect(result.invoice).toBe(existing);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});