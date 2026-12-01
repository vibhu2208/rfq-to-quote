import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    proformaInvoice: { findFirst: vi.fn() },
    invoice: { findFirst: vi.fn() },
    quote: { findUniqueOrThrow: vi.fn() },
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
  }),
}));

vi.mock("@/lib/accounting/fiscal", () => ({
  ensureOpenPeriod: vi.fn(),
}));

vi.mock("@/lib/accounting/parties", () => ({
  findOrCreateCustomerFromBuyer: vi.fn().mockResolvedValue({ id: "party-1" }),
  partyBillingSnapshot: vi.fn(),
}));

vi.mock("@/lib/accounting/document-series", () => ({
  allocateNextNumber: vi.fn(),
}));

vi.mock("@/lib/accounting/audit", () => ({
  writeAuditEvent: vi.fn(),
}));

import { prisma } from "@/lib/prisma";
import { createProformaFromQuote } from "@/lib/accounting/invoices";
import { AccountingError } from "@/lib/accounting/errors";

describe("createProformaFromQuote idempotency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.quote.findUniqueOrThrow).mockResolvedValue({
      id: "quote-1",
      buyerName: "Buyer",
      buyerCompany: "Buyer Co",
      buyerEmail: null,
      buyerPhone: null,
      buyerState: "Maharashtra",
      buyerAddress: "",
      buyerGstin: null,
      withGst: true,
      discountAmount: 0,
      deliveryCharge: 0,
      notes: "",
      lineItems: [],
    } as never);
  });

  it("blocks a second active proforma for the same quote", async () => {
    vi.mocked(prisma.proformaInvoice.findFirst).mockResolvedValue({
      id: "pf-1",
      number: "PI0001",
      status: "ISSUED",
    } as never);
    vi.mocked(prisma.invoice.findFirst).mockResolvedValue(null);

    await expect(createProformaFromQuote("quote-1")).rejects.toMatchObject({
      code: "QUOTE_ALREADY_HAS_PROFORMA",
    } satisfies Partial<AccountingError>);
  });
});