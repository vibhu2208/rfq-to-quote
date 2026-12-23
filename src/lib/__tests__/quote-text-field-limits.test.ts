import { describe, expect, it } from "vitest";
import {
  MAX_BUYER_ADDRESS_LENGTH,
  MAX_BUYER_COMPANY_LENGTH,
  MAX_QUOTE_NAME_LENGTH,
  quoteUpdateBodyNeedsLegacyTextLookup,
  stripUnchangedLegacyQuoteTextFields,
} from "@/lib/quote-commercial";
import { quoteUpdateSchema } from "@/lib/quote-persist";

describe("quote text field length constants", () => {
  it("exports expected max lengths", () => {
    expect(MAX_QUOTE_NAME_LENGTH).toBe(150);
    expect(MAX_BUYER_COMPANY_LENGTH).toBe(150);
    expect(MAX_BUYER_ADDRESS_LENGTH).toBe(400);
  });
});

describe("quoteUpdateSchema text field max lengths", () => {
  const over = (n: number) => "x".repeat(n + 1);

  it("rejects quoteName over max", () => {
    const parsed = quoteUpdateSchema.safeParse({
      quoteName: over(MAX_QUOTE_NAME_LENGTH),
    });
    expect(parsed.success).toBe(false);
  });

  it("accepts quoteName at max", () => {
    const parsed = quoteUpdateSchema.safeParse({
      quoteName: "x".repeat(MAX_QUOTE_NAME_LENGTH),
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects buyerCompany over max", () => {
    const parsed = quoteUpdateSchema.safeParse({
      buyerCompany: over(MAX_BUYER_COMPANY_LENGTH),
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects buyerAddress over max", () => {
    const parsed = quoteUpdateSchema.safeParse({
      buyerAddress: over(MAX_BUYER_ADDRESS_LENGTH),
    });
    expect(parsed.success).toBe(false);
  });

  it("allows PATCH that omits buyer scalars", () => {
    const parsed = quoteUpdateSchema.safeParse({ introText: "Hi" });
    expect(parsed.success).toBe(true);
  });
});

describe("quoteUpdateBodyNeedsLegacyTextLookup", () => {
  it("skips the stored-text lookup for ordinary save bodies", () => {
    expect(
      quoteUpdateBodyNeedsLegacyTextLookup({
        quoteName: "Cable quote",
        buyerCompany: "Acme",
        introText: "Hi",
      })
    ).toBe(false);
  });

  it("asks for stored text only when a saved field is over the limit", () => {
    expect(
      quoteUpdateBodyNeedsLegacyTextLookup({
        buyerCompany: "c".repeat(MAX_BUYER_COMPANY_LENGTH + 1),
      })
    ).toBe(true);
  });
});

describe("stripUnchangedLegacyQuoteTextFields", () => {
  const legacyCompany = "c".repeat(MAX_BUYER_COMPANY_LENGTH + 50);

  it("removes unchanged over-limit buyerCompany so schema can pass", () => {
    const body = {
      buyerCompany: legacyCompany,
      introText: "Updated",
    };
    const stripped = stripUnchangedLegacyQuoteTextFields(body, {
      buyerCompany: legacyCompany,
    });
    expect(stripped.buyerCompany).toBeUndefined();
    expect(stripped.introText).toBe("Updated");
    expect(quoteUpdateSchema.safeParse(stripped).success).toBe(true);
  });

  it("keeps changed over-limit buyerCompany for validation to reject", () => {
    const body = { buyerCompany: legacyCompany };
    const stripped = stripUnchangedLegacyQuoteTextFields(body, {
      buyerCompany: "c".repeat(10),
    });
    expect(stripped.buyerCompany).toBe(legacyCompany);
    expect(quoteUpdateSchema.safeParse(stripped).success).toBe(false);
  });
});