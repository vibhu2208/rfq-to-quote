import { describe, expect, it } from "vitest";
import {
  validateQuoteValidity,
  quoteValidityTermsPatchError,
  composeCommercialTerms,
} from "@/lib/quote-commercial";
import { collectReadinessGaps } from "@/lib/quote-readiness";

describe("validateQuoteValidity", () => {
  it.each([
    "15 days",
    "30 days",
    "7 working days",
    "Valid for 15 days",
    "2 weeks",
    "1 month",
    "Until 31 Dec 2026",
    "Immediate",
    "Same day",
    "",
  ])("accepts %j", (value) => {
    expect(validateQuoteValidity(value)).toBeNull();
  });

  it.each([
    ["-5 days", "positive duration"],
    ["-1 week", "positive duration"],
    ["-1", "positive duration"],
    ["-30", "positive duration"],
    ["-5", "positive duration"],
    ["0 days", "greater than 0"],
    ["0 weeks", "greater than 0"],
    ["0 months", "greater than 0"],
    ["0", "greater than 0"],
  ])("rejects %j", (value, fragment) => {
    const err = validateQuoteValidity(value);
    expect(err).toBeTruthy();
    expect(err!.toLowerCase()).toContain(fragment);
  });
});

describe("quoteValidityTermsPatchError", () => {
  const base = composeCommercialTerms({
    paymentTerms: "Against Delivery",
    validity: "15 days",
    delivery: "",
    extra: [],
  });

  it("allows edits that do not change validity", () => {
    const next = composeCommercialTerms({
      paymentTerms: "Net 30",
      validity: "15 days",
      delivery: "",
      extra: [],
    });
    expect(quoteValidityTermsPatchError(base, next)).toBeNull();
  });

  it("rejects changing validity to an invalid value", () => {
    const next = composeCommercialTerms({
      paymentTerms: "Against Delivery",
      validity: "-5 days",
      delivery: "",
      extra: [],
    });
    expect(quoteValidityTermsPatchError(base, next)).toMatch(/positive duration/i);
  });

  it("allows legacy invalid validity when unchanged", () => {
    const legacy = composeCommercialTerms({
      paymentTerms: "Against Delivery",
      validity: "-5 days",
      delivery: "",
      extra: [],
    });
    const paymentOnly = composeCommercialTerms({
      paymentTerms: "Net 30",
      validity: "-5 days",
      delivery: "",
      extra: [],
    });
    expect(quoteValidityTermsPatchError(legacy, paymentOnly)).toBeNull();
  });
});

describe("collectReadinessGaps invalid validity", () => {
  const readyBase = {
    buyerCompany: "Acme",
    buyerAddress: "1 Main St",
    buyerState: "Delhi",
    lines: [
      {
        name: "Cable",
        unitPrice: 100,
        hsnCode: "8544",
        qty: 1,
        unit: "pcs",
      },
    ],
  };

  it("blocks ready-to-send when validity is a negative duration", () => {
    const gaps = collectReadinessGaps({
      ...readyBase,
      validity: "-5 days",
    });
    expect(gaps.some((g) => g.id === "validity-invalid")).toBe(true);
    expect(gaps.some((g) => g.id === "validity")).toBe(false);
  });
});