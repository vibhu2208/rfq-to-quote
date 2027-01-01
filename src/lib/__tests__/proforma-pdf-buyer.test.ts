import { describe, expect, it } from "vitest";
import { resolveProformaPdfBuyer } from "@/lib/pdf/render-proforma-buffer";

describe("resolveProformaPdfBuyer", () => {
  it("uses invoice party display name when legal name is a GSTIN", () => {
    const buyer = resolveProformaPdfBuyer({
      billingSnapshot: { buyer: { name: "Contact" } },
      party: {
        legalName: "22AAAAA0000A1Z5",
        tradeName: "QA GST Co",
        gstin: "22AAAAA0000A1Z5",
        placeOfSupplyCode: "UP",
        email: null,
        phone: null,
      },
      quote: { buyerCompany: "QA GST Co", buyerName: null },
      lines: [],
    } as Parameters<typeof resolveProformaPdfBuyer>[0]);

    expect(buyer.company).toBe("QA GST Co");
    expect(buyer.gstin).toBe("22AAAAA0000A1Z5");
  });
});