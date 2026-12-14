import { describe, expect, it } from "vitest";
import {
  enrichAccountingLinesWithProductHsn,
  invoicePartyDisplayName,
  resolveInvoiceLineHsn,
} from "@/lib/invoice-display";

describe("invoicePartyDisplayName", () => {
  const gstinParty = {
    legalName: "09AALCT9919K1ZR",
    tradeName: null,
    gstinLegalName: null,
    gstin: "09AALCT9919K1ZR",
    code: "C-1001",
  };

  it("uses quote buyer company when party legal name is a GSTIN", () => {
    expect(
      invoicePartyDisplayName(gstinParty, {
        buyerCompany: "Techline Infra Pvt Ltd",
        buyerName: "Ravi Kumar",
      })
    ).toBe("Techline Infra Pvt Ltd");
  });

  it("falls back to quote buyer name when company is empty", () => {
    expect(
      invoicePartyDisplayName(gstinParty, {
        buyerCompany: "",
        buyerName: "Ravi Kumar",
      })
    ).toBe("Ravi Kumar");
  });

  it("uses trade name from party without needing quote", () => {
    expect(
      invoicePartyDisplayName(
        { ...gstinParty, tradeName: "Techline Infra" },
        null
      )
    ).toBe("Techline Infra");
  });

  it("uses client code before GSTIN when no names exist", () => {
    expect(invoicePartyDisplayName(gstinParty, null)).toBe("Client C-1001");
  });
});

describe("resolveInvoiceLineHsn", () => {
  it("prefers line hsn over product", () => {
    expect(
      resolveInvoiceLineHsn({
        hsnCode: "847130",
        product: { hsnCode: "851712" },
      })
    ).toBe("847130");
  });

  it("falls back to product hsn when line is empty", () => {
    expect(
      resolveInvoiceLineHsn({
        hsnCode: "",
        product: { hsnCode: "851712" },
      })
    ).toBe("851712");
  });

  it("returns null when neither is set", () => {
    expect(
      resolveInvoiceLineHsn({
        hsnCode: null,
        product: { hsnCode: "" },
      })
    ).toBeNull();
  });
});

describe("enrichAccountingLinesWithProductHsn", () => {
  it("fills missing line hsn from catalog lookup", async () => {
    const lines = [
      { productId: "p1", hsnCode: null },
      { productId: "p2", hsnCode: "847130" },
      { productId: null, hsnCode: null },
    ];
    const enriched = await enrichAccountingLinesWithProductHsn(lines, async (ids) => {
      expect(ids).toEqual(["p1"]);
      return [{ id: "p1", hsnCode: "851712" }];
    });
    expect(enriched[0]!.hsnCode).toBe("851712");
    expect(enriched[1]!.hsnCode).toBe("847130");
    expect(enriched[2]!.hsnCode).toBeNull();
  });
});