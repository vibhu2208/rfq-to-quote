import { describe, expect, it } from "vitest";
import {
  shouldAutoCreateNewQuoteDraft,
  shouldAutoCreateNewQuoteDraftFromForm,
  type ShouldAutoCreateNewQuoteDraftForm,
  type ShouldAutoCreateNewQuoteDraftInput,
} from "@/lib/quote-should-auto-create-draft";
import { DEFAULT_QUOTE_UNIT } from "@/lib/quote-format";

function pristineNewQuote(
  overrides: Partial<ShouldAutoCreateNewQuoteDraftInput> = {}
): ShouldAutoCreateNewQuoteDraftInput {
  return {
    quoteName: "",
    buyerName: "",
    buyerCompany: "",
    buyerEmail: "",
    buyerPhone: "",
    buyerState: "",
    buyerAddress: "",
    buyerGstin: "",
    deliveryCharge: 0,
    discountPercent: 0,
    discountAmount: 0,
    otherTaxAmount: 0,
    otherTaxLabel: "",
    notes: "",
    lineItems: [
      {
        productId: null,
        description: "",
        aliasName: "",
        qty: 1,
        unit: DEFAULT_QUOTE_UNIT,
        unitPrice: 0,
        taxRate: 18,
        hsnCode: "",
        discountPercent: 0,
      },
    ],
    ...overrides,
  };
}

describe("shouldAutoCreateNewQuoteDraft", () => {
  it("returns false for pristine /quotes/new (one empty ₹0 line, untouched)", () => {
    expect(shouldAutoCreateNewQuoteDraft(pristineNewQuote())).toBe(false);
  });

  it("returns true when the user sets a quote name", () => {
    expect(
      shouldAutoCreateNewQuoteDraft(pristineNewQuote({ quoteName: "Panel bid" }))
    ).toBe(true);
  });

  it("returns true when buyer details are filled", () => {
    expect(
      shouldAutoCreateNewQuoteDraft(
        pristineNewQuote({ buyerCompany: "Acme Industries" })
      )
    ).toBe(true);
  });

  it("returns true when a line has a name or non-zero price", () => {
    expect(
      shouldAutoCreateNewQuoteDraft(
        pristineNewQuote({
          lineItems: [
            {
              productId: null,
              description: "",
              aliasName: "CAT6 patch cord",
              qty: 1,
              unit: DEFAULT_QUOTE_UNIT,
              unitPrice: 0,
              taxRate: 18,
            },
          ],
        })
      )
    ).toBe(true);
    expect(
      shouldAutoCreateNewQuoteDraft(
        pristineNewQuote({
          lineItems: [
            {
              productId: null,
              description: "",
              aliasName: "",
              qty: 1,
              unit: DEFAULT_QUOTE_UNIT,
              unitPrice: 120,
              taxRate: 18,
            },
          ],
        })
      )
    ).toBe(true);
  });

  it("returns true when rfqId is present (RFQ-linked new quote)", () => {
    expect(
      shouldAutoCreateNewQuoteDraft(pristineNewQuote({ rfqId: "rfq_abc" }))
    ).toBe(true);
  });

  it("returns true for an existing saved quote (quoteId present)", () => {
    expect(
      shouldAutoCreateNewQuoteDraft(
        pristineNewQuote({ quoteId: "cm123saved", quoteName: "" })
      )
    ).toBe(true);
  });
});

function pristineNewQuoteForm(
  overrides: Partial<ShouldAutoCreateNewQuoteDraftForm> = {}
): ShouldAutoCreateNewQuoteDraftForm {
  const { lineItems } = pristineNewQuote();
  return {
    quoteName: "",
    buyerName: "",
    buyerCompany: "",
    buyerEmail: "",
    buyerPhone: "",
    buyerState: "",
    buyerAddress: "",
    buyerGstin: "",
    deliveryCharge: 0,
    discountPercent: 0,
    discountAmount: 0,
    otherTaxAmount: 0,
    otherTaxLabel: "",
    notes: "",
    lineItems,
    ...overrides,
  };
}

describe("shouldAutoCreateNewQuoteDraftFromForm", () => {
  it("returns false for pristine form state (boolean, not a truthy object)", () => {
    const result = shouldAutoCreateNewQuoteDraftFromForm(pristineNewQuoteForm());
    expect(result).toBe(false);
    expect(typeof result).toBe("boolean");
  });

  it("returns true when the form has user edits", () => {
    expect(
      shouldAutoCreateNewQuoteDraftFromForm(
        pristineNewQuoteForm({ quoteName: "Edited name" })
      )
    ).toBe(true);
  });
});