import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/api", () => ({
  requireSession: vi.fn(async () => ({
    session: { user: { id: "rep-1" } },
    error: null,
  })),
}));

vi.mock("@/lib/api/session-user", () => ({
  requireUserId: vi.fn(() => ({ userId: "rep-1", error: null })),
}));

const getAccessScope = vi.fn();
vi.mock("@/lib/access/scope", () => ({
  getAccessScope: (...args: unknown[]) => getAccessScope(...args),
}));

const findFirst = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    proformaInvoice: {
      findFirst: (...args: unknown[]) => findFirst(...args),
    },
  },
}));

const convertProformaToTaxInvoice = vi.fn();
vi.mock("@/lib/accounting/invoices", () => ({
  convertProformaToTaxInvoice: (...args: unknown[]) =>
    convertProformaToTaxInvoice(...args),
  serializeInvoice: vi.fn((row: unknown) => row),
}));

describe("POST /api/invoices owner scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAccessScope.mockResolvedValue({
      userId: "rep-1",
      organisationId: "org-1",
      canViewAllProformas: false,
      canViewAllInvoices: false,
      canViewAllQuotes: false,
    });
  });

  it("returns 404 when converting another rep's proforma", async () => {
    findFirst.mockResolvedValue(null);
    const { POST } = await import("@/app/api/invoices/route");
    const req = new NextRequest("http://localhost/api/invoices", {
      method: "POST",
      body: JSON.stringify({ proformaId: "pf-other" }),
      headers: { "content-type": "application/json" },
    });
    const res = await POST(req);
    expect(res.status).toBe(404);
    expect(convertProformaToTaxInvoice).not.toHaveBeenCalled();
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "pf-other",
          quote: { is: { ownerUserId: "rep-1" } },
        }),
      })
    );
  });
});
