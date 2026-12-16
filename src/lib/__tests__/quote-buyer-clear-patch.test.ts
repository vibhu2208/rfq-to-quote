import { describe, expect, it } from "vitest";
import { buildKeepalivePatchBody } from "@/lib/quote-autosave-payload";
import { quoteUpdateSchema } from "@/lib/quote-persist";
import {
  buildQuoteHydrationBaseline,
  normalizeQuotePatchFieldValue,
} from "@/lib/quote-save-patch";

const BUYER_SCALAR_KEYS = [
  "buyerName",
  "buyerCompany",
  "buyerEmail",
  "buyerPhone",
  "buyerState",
  "buyerAddress",
  "buyerGstin",
] as const;

describe("quoteUpdateSchema cleared buyer scalars", () => {
  it.each(BUYER_SCALAR_KEYS)("accepts null for %s (autosave payload)", (key) => {
    const parsed = quoteUpdateSchema.safeParse({ [key]: null });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data[key]).toBe("");
    }
  });

  it("accepts null buyerPhone in a PATCH body with fieldBases", () => {
    const parsed = quoteUpdateSchema.safeParse({
      buyerPhone: null,
      fieldBases: { buyerPhone: "+919876543210" },
      clientSavedAt: Date.now(),
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.buyerPhone).toBe("");
    }
  });
});

describe("autosave clears optional buyer fields", () => {
  it("diff emits null for cleared phone and schema accepts the PATCH body", () => {
    const priorPhone = "+919876543210";
    const acknowledged = buildQuoteHydrationBaseline({
      buyerPhone: priorPhone,
      buyerName: "Buyer",
    });
    const latest = buildQuoteHydrationBaseline({
      buyerPhone: "",
      buyerName: "Buyer",
    });
    expect(normalizeQuotePatchFieldValue("buyerPhone", "")).toBeNull();
    const patch = buildKeepalivePatchBody(acknowledged, latest);
    expect(patch).toEqual({ buyerPhone: null });

    const body = {
      ...patch,
      fieldBases: { buyerPhone: priorPhone },
    };
    const parsed = quoteUpdateSchema.safeParse(body);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.buyerPhone).toBe("");
    }
  });

  it("diff emits null for cleared GSTIN and schema accepts the PATCH body", () => {
    const priorGstin = "27AAAAA0000A1Z5";
    const acknowledged = buildQuoteHydrationBaseline({
      buyerGstin: priorGstin,
    });
    const latest = buildQuoteHydrationBaseline({
      buyerGstin: "",
    });
    const patch = buildKeepalivePatchBody(acknowledged, latest);
    expect(patch).toEqual({ buyerGstin: null });

    const parsed = quoteUpdateSchema.safeParse({
      ...patch,
      fieldBases: { buyerGstin: priorGstin },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.buyerGstin).toBe("");
    }
  });
});