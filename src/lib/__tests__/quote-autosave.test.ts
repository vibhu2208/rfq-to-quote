import { describe, expect, it } from "vitest";
import {
  composeCommercialTerms,
  parseCommercialTerms,
} from "@/lib/quote-commercial";
import {
  buildCommercialFieldBases,
  buildQuoteFieldBases,
  buildQuoteHydrationBaseline,
  buildQuotePatchEnvelope,
  detectCommercialFieldConflicts,
  detectQuoteFieldConflicts,
  diffQuoteSavePayload,
  mergeCommercialTermsSubfields,
  mergeQuotePatchAcknowledgement,
  mergeQuotePatchBaseline,
  reconcileCommercialTermsFromPatchAck,
  reconcileLineItemsFromPatchAck,
  reconcileScalarsFromPatchAck,
  resolveCommercialFieldBasesForTermsPatch,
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

  it("detects external field conflict but allows own-tab advance", () => {
    const existing = { buyerName: "Acme", termsText: "Net 30" };
    const bases = { termsText: "Net 30" };
    expect(
      detectQuoteFieldConflicts(existing, { termsText: "Net 15" }, bases)
    ).toEqual([]);
    expect(
      detectQuoteFieldConflicts(
        { buyerName: "Acme", termsText: "Other tab" },
        { termsText: "Net 15" },
        bases
      )
    ).toEqual(["termsText"]);
  });

  it("builds field bases only for patched keys", () => {
    const ack = { buyerName: "A", termsText: "t0" };
    const patch = { termsText: "t1", buyerName: "B" };
    expect(buildQuoteFieldBases(ack, patch)).toEqual({
      buyerName: "A",
      termsText: "t0",
    });
  });

  it("advances ack from server after PATCH even when the user kept typing", () => {
    const ack = { termsText: "a", introText: "" };
    const sent = { termsText: "ab" };
    const current = { termsText: "abc" };
    const next = mergeQuotePatchAcknowledgement(ack, sent, current, {
      termsText: "ab",
    });
    expect(next.termsText).toBe("ab");
    expect(next.introText).toBeNull();
  });

  it("treats null and empty string as equal for conflict checks", () => {
    expect(
      detectQuoteFieldConflicts(
        { introText: null },
        { introText: "hello" },
        { introText: "" }
      )
    ).toEqual([]);
  });

  it("allows merge when another tab left a field unchanged", () => {
    const existing = {
      buyerName: "Acme",
      termsText: "Updated by tab 1",
      introText: "",
    };
    expect(
      detectQuoteFieldConflicts(
        existing,
        { introText: "New intro" },
        { introText: "" }
      )
    ).toEqual([]);
    expect(
      detectQuoteFieldConflicts(
        existing,
        { introText: "Conflict" },
        { introText: "Stale wrong base" }
      )
    ).toEqual(["introText"]);
  });

  it("merges commercial sub-fields independently for two-tab edits", () => {
    const base = composeCommercialTerms({
      paymentTerms: "Against Delivery",
      validity: "",
      delivery: "",
      extra: [],
    });
    const tabAPayment = composeCommercialTerms({
      paymentTerms: "Net 152",
      validity: "",
      delivery: "",
      extra: [],
    });
    const tabBValidity = composeCommercialTerms({
      paymentTerms: "Net 152",
      validity: "30 days",
      delivery: "",
      extra: [],
    });
    const bases = buildCommercialFieldBases(base, tabBValidity)!;
    expect(
      detectCommercialFieldConflicts(tabAPayment, tabBValidity, bases)
    ).toEqual([]);
    const merged = mergeCommercialTermsSubfields(tabAPayment, tabBValidity, {
      validity: "",
    });
    expect(parseCommercialTerms(merged).paymentTerms).toBe("Net 152");
    expect(parseCommercialTerms(merged).validity).toBe("30 days");
  });

  it("PATCH envelope contains only dirty scalar keys and commercial sub-keys", () => {
    const ack = {
      buyerName: "Buyer",
      introText: "",
      ...termsPayload("Net 30", "", ""),
    };
    const patch = diffQuoteSavePayload(ack, {
      ...ack,
      ...termsPayload("Net 30", "14 days", ""),
    })!;
    expect(Object.keys(patch)).toEqual(["termsText"]);
    const env = buildQuotePatchEnvelope(ack, patch);
    expect(env.fieldBases).toEqual({ termsText: ack.termsText });
    expect(env.commercialFieldBases).toEqual({ validity: "" });
    expect(env.commercialFieldBases).not.toHaveProperty("paymentTerms");
  });

  it("derives commercialFieldBases from field base when client omitted envelope sub-keys", () => {
    const ack = termsPayload("Net 30", "", "").termsText;
    const staleTabB = termsPayload("Net 30", "271 days", "").termsText;
    const derived = resolveCommercialFieldBasesForTermsPatch(staleTabB, {
      ackTermsText: ack,
    });
    expect(derived).toEqual({ validity: "" });
    expect(derived).not.toHaveProperty("paymentTerms");
  });

  it("builds commercialFieldBases only for changed sub-keys", () => {
    const ack = termsPayload("Net 30", "14 days", "3 days").termsText;
    const next = termsPayload("Net 45", "14 days", "3 days").termsText;
    const env = buildQuotePatchEnvelope(
      { termsText: ack },
      { termsText: next }
    );
    expect(env.commercialFieldBases).toEqual({ paymentTerms: "Net 30" });
  });

  it("reconciles stale-tab payment from server-merged termsText after validity-only PATCH", () => {
    const start = termsPayload("Net 30", "30 days", "7 working days");
    const localSent = termsPayload("Net 30", "291 days", "7 working days");
    const serverMerged = termsPayload("Net 291", "291 days", "7 working days");

    const local = parseCommercialTerms(localSent.termsText);
    const reconciled = reconcileCommercialTermsFromPatchAck(
      local,
      localSent.termsText,
      serverMerged.termsText,
      { validity: "30 days" }
    );
    expect(reconciled).not.toBeNull();
    expect(reconciled!.paymentTerms).toBe("Net 291");
    expect(reconciled!.validity).toBe("291 days");

    const acknowledged = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      ...start,
    });
    const sentPatch = localSent;
    const serverSaved = serverMerged;
    const currentAfterEdit = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      ...localSent,
    });
    const nextAck = mergeQuotePatchAcknowledgement(
      acknowledged,
      sentPatch,
      currentAfterEdit,
      serverSaved
    );
    expect(diffQuoteSavePayload(nextAck, currentAfterEdit)).toBeNull();
    const reconciledPayload = {
      ...acknowledged,
      ...termsPayload(
        reconciled!.paymentTerms,
        reconciled!.validity,
        reconciled!.delivery
      ),
    };
    expect(diffQuoteSavePayload(nextAck, reconciledPayload)).toEqual({
      termsText: reconciledPayload.termsText,
    });
    const strayPaymentPatch = diffQuoteSavePayload(nextAck, {
      ...currentAfterEdit,
      ...termsPayload("Net 45", "291 days", "7 working days"),
    });
    expect(strayPaymentPatch).toEqual({
      termsText: termsPayload("Net 45", "291 days", "7 working days").termsText,
    });
  });

  it("does not overwrite an in-flight line discount when the server omits it", () => {
    const localLines = [
      { sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 10 },
    ];
    const sentLines = [{ sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 10 }];
    const serverLines = [{ sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 0 }];
    expect(
      reconcileLineItemsFromPatchAck(localLines, sentLines, serverLines)
    ).toBeNull();
    const ack = mergeQuotePatchAcknowledgement(
      { buyerName: "Buyer", lineItems: localLines },
      { lineItems: sentLines },
      { buyerName: "Buyer", lineItems: localLines },
      { lineItems: serverLines }
    );
    const editor = { buyerName: "Buyer", lineItems: localLines };
    expect(
      (ack.lineItems as { discountPercent: number }[])[0].discountPercent
    ).toBe(10);
    expect(diffQuoteSavePayload(ack, editor)).toBeNull();
    const scalar = reconcileScalarsFromPatchAck(
      editor,
      { lineItems: sentLines },
      { lineItems: serverLines }
    );
    expect(scalar).toBeNull();
  });

  it("remains dirty versus ack when server ack lacks a term field still in the editor", () => {
    const acknowledged = mergeQuotePatchAcknowledgement(
      {
        buyerName: "Buyer",
        ...termsPayload("Net 15", "14 days", ""),
      },
      termsPayload("Net 15", "14 days", ""),
      {
        buyerName: "Buyer",
        ...termsPayload("Net 15", "14 days", "10 days"),
      },
      termsPayload("Net 15", "14 days", "")
    );
    const editor = {
      buyerName: "Buyer",
      ...termsPayload("Net 15", "14 days", "10 days"),
    };
    expect(diffQuoteSavePayload(acknowledged, editor)).toEqual(
      termsPayload("Net 15", "14 days", "10 days")
    );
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