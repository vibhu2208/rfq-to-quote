import { describe, expect, it } from "vitest";
import {
  composeCommercialTerms,
  parseCommercialTerms,
} from "@/lib/quote-commercial";
import {
  diffQuoteSavePayload,
  mergeQuotePatchBaseline,
  shouldIgnoreStaleQuoteSave,
} from "@/lib/quote-save-patch";

function termsPayload(payment: string, validity: string, delivery: string) {
  return {
    termsText: composeCommercialTerms({
      paymentTerms: payment,
      validity,
      delivery,
      extra: [],
    }),
  };
}

describe("quote autosave partial patch", () => {
  it("sends only termsText when commercial fields change in sequence", () => {
    const base = {
      buyerName: "Acme",
      subtotal: 100,
      lineItems: [{ aliasName: "Cable", qty: 1, unitPrice: 100 }],
    };
    const afterPayment = {
      ...base,
      ...termsPayload("Net 30", "30 days", "7 working days"),
    };
    const afterValidity = {
      ...afterPayment,
      ...termsPayload("Net 30", "45 days", "7 working days"),
    };
  const patchPayment = diffQuoteSavePayload(base, afterPayment);
    expect(patchPayment).toEqual({
      termsText: afterPayment.termsText,
    });

    const patchValidity = diffQuoteSavePayload(afterPayment, afterValidity);
    expect(patchValidity).toEqual({
      termsText: afterValidity.termsText,
    });
    expect(parseCommercialTerms(afterValidity.termsText).validity).toBe("45 days");
  });

  it("ignores stale save responses when the editor generation advanced", () => {
    expect(shouldIgnoreStaleQuoteSave(2, 3)).toBe(true);
    expect(shouldIgnoreStaleQuoteSave(4, 4)).toBe(false);
  });

  it("reproduces rapid payment → validity → delivery patches without full payload", () => {
    let prev: Record<string, unknown> = {
      buyerName: "Buyer",
      termsText: composeCommercialTerms({
        paymentTerms: "Against Delivery",
        validity: "",
        delivery: "",
        extra: [],
      }),
    };
    const steps = [
      termsPayload("Net 15", "", ""),
      termsPayload("Net 15", "14 days", ""),
      termsPayload("Net 15", "14 days", "10 days"),
    ];
    const patches: Record<string, unknown>[] = [];
    for (const step of steps) {
      const next = { ...prev, ...step };
      const patch = diffQuoteSavePayload(prev, next);
      expect(patch).not.toBeNull();
      patches.push(patch!);
      prev = next;
    }
    expect(patches.every((p) => Object.keys(p).length === 1 && "termsText" in p)).toBe(
      true
    );
    expect(parseCommercialTerms(prev.termsText as string).delivery).toBe("10 days");
  });

  it("keeps only the latest delivery after overlapping PATCH baselines", () => {
    const acknowledged = {
      buyerName: "Buyer",
      termsText: composeCommercialTerms({
        paymentTerms: "Against Delivery",
        validity: "30 days",
        delivery: "4 days",
        extra: [],
      }),
    };
    let sent: Record<string, unknown> = { ...acknowledged };

    const paymentPatch = diffQuoteSavePayload(sent, {
      ...acknowledged,
      ...termsPayload("Net 15", "30 days", "4 days"),
    })!;
    sent = mergeQuotePatchBaseline(sent, paymentPatch);

    const deliveryPatch = diffQuoteSavePayload(sent, {
      ...acknowledged,
      ...termsPayload("Net 15", "30 days", "5 days"),
    })!;
    expect(deliveryPatch).toEqual({
      termsText: composeCommercialTerms({
        paymentTerms: "Net 15",
        validity: "30 days",
        delivery: "5 days",
        extra: [],
      }),
    });
    expect(parseCommercialTerms(deliveryPatch.termsText as string).delivery).toBe(
      "5 days"
    );
  });
});