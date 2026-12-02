import { describe, expect, it } from "vitest";
import { executeQuotePatch } from "@/lib/quote-patch-save-queue";
import {
  buildQuoteHydrationBaseline,
  diffQuoteSavePayload,
} from "@/lib/quote-save-patch";
import { composeCommercialTerms } from "@/lib/quote-commercial";

function baseline(extra: Record<string, unknown> = {}) {
  return buildQuoteHydrationBaseline({
    buyerName: "Buyer",
    termsText: composeCommercialTerms({
      paymentTerms: "Against Delivery",
      validity: "",
      delivery: "",
      extra: [],
    }),
    lineItems: [{ sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 0 }],
    subtotal: 100,
    grandTotal: 100,
    ...extra,
  });
}

describe("executeQuotePatch", () => {
  it("sends one PATCH and advances acknowledgement", async () => {
    const acknowledged = baseline();
    const current = baseline({
      lineItems: [{ sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 5 }],
      subtotal: 95,
      grandTotal: 95,
    });
    let patchCalls = 0;

    const result = await executeQuotePatch({
      acknowledged,
      current,
      patch: async (body) => {
        patchCalls += 1;
        expect(body.lineItems).toBeTruthy();
        return { ok: true, saved: { ...acknowledged, ...body } };
      },
    });

    expect(patchCalls).toBe(1);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(diffQuoteSavePayload(result.nextAck, current)).toBeNull();
    }
  });

  it("returns without PATCH when payloads match", async () => {
    const acknowledged = baseline();
    let patchCalls = 0;
    const result = await executeQuotePatch({
      acknowledged,
      current: acknowledged,
      patch: async () => {
        patchCalls += 1;
        return { ok: true, saved: {} };
      },
    });
    expect(patchCalls).toBe(0);
    expect(result.ok).toBe(true);
  });

  it("surfaces failure without advancing acknowledgement", async () => {
    const acknowledged = baseline();
    const current = baseline({ buyerName: "Buyer 2" });
    const result = await executeQuotePatch({
      acknowledged,
      current,
      patch: async () => ({ ok: false, status: 500, error: "fail" }),
    });
    expect(result.ok).toBe(false);
    expect(diffQuoteSavePayload(acknowledged, current)).not.toBeNull();
  });
});