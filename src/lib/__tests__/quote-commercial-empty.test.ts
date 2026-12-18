import { describe, expect, it } from "vitest";
import { buildKeepalivePatchBody } from "@/lib/quote-autosave-payload";
import {
  composeCommercialTerms,
  parseCommercialTerms,
  visibleQuoteTerms,
} from "@/lib/quote-commercial";
import { quoteUpdateSchema } from "@/lib/quote-persist";
import { buildQuoteHydrationBaseline } from "@/lib/quote-save-patch";

describe("empty commercial fields", () => {
  it("omits payment, validity, and delivery when they are blank", () => {
    expect(
      composeCommercialTerms({
        paymentTerms: "",
        validity: "",
        delivery: "",
        extra: ["Prices are ex-works."],
      })
    ).toBe("Prices are ex-works.");
  });

  it("keeps only the commercial lines that have a value", () => {
    expect(
      composeCommercialTerms({
        paymentTerms: "Net 30",
        validity: "",
        delivery: "Within 7 days",
        extra: [],
      })
    ).toBe("Payment Terms: Net 30\nDelivery: Within 7 days");
  });

  it("does not invent Against Delivery when payment terms are missing", () => {
    const parsed = parseCommercialTerms("");
    expect(parsed.paymentTerms).toBe("");
    expect(parsed.validity).toBe("");
    expect(parsed.delivery).toBe("");
  });

  it("hides Not specified validity and delivery on the printed quote", () => {
    expect(
      visibleQuoteTerms(
        "Payment Terms: Against Delivery\nValidity: Not specified\nDelivery: Not specified\nPrices are ex-works."
      )
    ).toBe("Payment Terms: Against Delivery\nPrices are ex-works.");
  });

  it("returns empty terms when nothing was mentioned", () => {
    expect(visibleQuoteTerms("")).toBe("");
    expect(
      visibleQuoteTerms(
        "Payment Terms: \nValidity: Not specified\nDelivery: Not specified"
      )
    ).toBe("");
  });

  it("lets autosave persist cleared commercial terms", () => {
    const acknowledged = buildQuoteHydrationBaseline({
      termsText:
        "Payment Terms: Net 30\nValidity: 15 days\nDelivery: Within 7 days",
    });
    const latest = buildQuoteHydrationBaseline({ termsText: "" });
    const patch = buildKeepalivePatchBody(acknowledged, latest);
    expect(patch).toEqual({ termsText: null });

    const parsed = quoteUpdateSchema.safeParse({
      ...patch,
      fieldBases: { termsText: acknowledged.termsText },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.termsText).toBe("");
    }
  });
});
