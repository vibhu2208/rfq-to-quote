import { describe, expect, it } from "vitest";
import {
  findIssuedSiblingInvoice,
  isProformaFullyPaid,
  isProformaPaymentLocked,
  pickPrimaryLinkedInvoice,
  proformaLineGstAmount,
  proformaRemainingBalance,
} from "@/lib/accounting/proforma-detail";

describe("pickPrimaryLinkedInvoice", () => {
  const base = { id: "1", number: "INV0001", createdAt: "2026-01-01T00:00:00Z" };

  it("prefers ISSUED over DRAFT", () => {
    const chosen = pickPrimaryLinkedInvoice([
      { ...base, id: "draft", number: "INV0001", status: "DRAFT" },
      {
        ...base,
        id: "issued",
        number: "INV0002",
        status: "ISSUED",
        createdAt: "2026-01-02T00:00:00Z",
      },
    ]);
    expect(chosen?.id).toBe("issued");
    expect(chosen?.number).toBe("INV0002");
  });

  it("prefers PAID over ISSUED and DRAFT", () => {
    const chosen = pickPrimaryLinkedInvoice([
      { ...base, status: "DRAFT" },
      { ...base, id: "2", number: "INV0002", status: "ISSUED" },
      { ...base, id: "3", number: "INV0003", status: "PAID" },
    ]);
    expect(chosen?.status).toBe("PAID");
    expect(chosen?.number).toBe("INV0003");
  });

  it("ignores CANCELLED and VOID invoices", () => {
    const chosen = pickPrimaryLinkedInvoice([
      { ...base, status: "CANCELLED" },
      { ...base, id: "2", number: "INV0002", status: "VOID" },
      { ...base, id: "3", number: "INV0003", status: "DRAFT" },
    ]);
    expect(chosen?.number).toBe("INV0003");
  });

  it("breaks ties by newer createdAt then higher invoice number", () => {
    const chosen = pickPrimaryLinkedInvoice([
      {
        ...base,
        id: "a",
        number: "INV0001",
        status: "ISSUED",
        createdAt: "2026-01-01T00:00:00Z",
      },
      {
        ...base,
        id: "b",
        number: "INV0002",
        status: "ISSUED",
        createdAt: "2026-01-03T00:00:00Z",
      },
    ]);
    expect(chosen?.id).toBe("b");
  });
});

describe("findIssuedSiblingInvoice", () => {
  const base = { number: "INV0001", createdAt: "2026-01-01T00:00:00Z" };

  it("returns an ISSUED invoice that is not the current draft", () => {
    const sibling = findIssuedSiblingInvoice(
      [
        { ...base, id: "draft", status: "DRAFT" },
        { ...base, id: "issued", number: "INV0002", status: "ISSUED" },
      ],
      "draft"
    );
    expect(sibling?.id).toBe("issued");
  });

  it("ignores CANCELLED siblings", () => {
    const sibling = findIssuedSiblingInvoice(
      [{ ...base, id: "cancelled", status: "CANCELLED" }],
      "draft"
    );
    expect(sibling).toBeUndefined();
  });

  it("finds a sibling when the current invoice is already ISSUED", () => {
    const sibling = findIssuedSiblingInvoice(
      [
        { ...base, id: "inv-3", number: "INV0003", status: "ISSUED" },
        { ...base, id: "inv-4", number: "INV0004", status: "PAID" },
      ],
      "inv-3"
    );
    expect(sibling?.id).toBe("inv-4");
    expect(sibling?.number).toBe("INV0004");
  });

  it("finds a sibling when the current invoice is PAID", () => {
    const sibling = findIssuedSiblingInvoice(
      [
        { ...base, id: "inv-3", number: "INV0003", status: "ISSUED" },
        { ...base, id: "inv-4", number: "INV0004", status: "PAID" },
      ],
      "inv-4"
    );
    expect(sibling?.id).toBe("inv-3");
  });
});

describe("proformaLineGstAmount", () => {
  it("sums CGST, SGST, IGST, and cess", () => {
    expect(
      proformaLineGstAmount({
        cgstAmount: 90,
        sgstAmount: 90,
        igstAmount: 0,
        cessAmount: 0,
      })
    ).toBe(180);
    expect(
      proformaLineGstAmount({
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 180,
        cessAmount: 5,
      })
    ).toBe(185);
  });
});

describe("proforma payment helpers", () => {
  it("computes remaining balance", () => {
    expect(proformaRemainingBalance(44_792.8, 20_000)).toBe(24_792.8);
    expect(proformaRemainingBalance(44_792.8, 44_792.8)).toBe(0);
  });

  it("detects fully paid proformas", () => {
    expect(isProformaFullyPaid(100, 100)).toBe(true);
    expect(isProformaFullyPaid(100, 50)).toBe(false);
  });

  it("locks payments when fully paid or converted", () => {
    expect(isProformaPaymentLocked(100, 100, false)).toBe(true);
    expect(isProformaPaymentLocked(100, 0, true)).toBe(true);
    expect(isProformaPaymentLocked(100, 50, false)).toBe(false);
  });
});