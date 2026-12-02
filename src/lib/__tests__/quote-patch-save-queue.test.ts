import { describe, expect, it } from "vitest";
import { QuotePatchSaveQueue } from "@/lib/quote-patch-save-queue";
import {
  composeCommercialTerms,
  parseCommercialTerms,
} from "@/lib/quote-commercial";
import {
  buildQuoteHydrationBaseline,
  diffQuoteSavePayload,
  reconcileCommercialTermsFromPatchAck,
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

describe("QuotePatchSaveQueue", () => {
  it("coalesces three rapid term edits into at most two PATCHes", async () => {
    let acknowledged = {
      buyerName: "Buyer",
      termsText: composeCommercialTerms({
        paymentTerms: "Against Delivery",
        validity: "",
        delivery: "",
        extra: [],
      }),
    };
    let current = { ...acknowledged };
    let patchCalls = 0;
    let maxInFlight = 0;
    let inFlight = 0;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      patch: async (body) => {
        patchCalls += 1;
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 30));
        if (typeof body.termsText === "string") {
          acknowledged = { ...acknowledged, termsText: body.termsText };
        }
        inFlight -= 1;
        return { ok: true, updatedAt: new Date().toISOString(), saved: {} };
      },
    });

    current = { ...current, ...termsPayload("Net 15", "", "") };
    void queue.scheduleDebounced(0);
    await new Promise((r) => setTimeout(r, 5));
    current = { ...current, ...termsPayload("Net 15", "14 days", "") };
    current = { ...current, ...termsPayload("Net 15", "14 days", "10 days") };

    const ok = await queue.flushNow();
    expect(ok).toBe(true);
    expect(patchCalls).toBeLessThanOrEqual(2);
    expect(maxInFlight).toBe(1);
    expect(
      parseCommercialTerms(acknowledged.termsText as string).delivery
    ).toBe("10 days");
    expect(diffQuoteSavePayload(acknowledged, current)).toBeNull();
  });

  it("keeps the latest value when typing continues during a slow PATCH", async () => {
    let acknowledged = { buyerName: "Buyer", termsText: "base" };
    let current = { ...acknowledged, termsText: "a" };
    let slowFirst = true;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      patch: async (body) => {
        const delay = slowFirst ? 50 : 5;
        slowFirst = false;
        await new Promise((r) => setTimeout(r, delay));
        if (typeof body.termsText === "string") {
          acknowledged = { ...acknowledged, termsText: body.termsText };
        }
        return { ok: true, updatedAt: new Date().toISOString(), saved: {} };
      },
    });

    void queue.flushNow();
    await new Promise((r) => setTimeout(r, 10));
    current = { ...current, termsText: "ab" };
    await new Promise((r) => setTimeout(r, 10));
    current = { ...current, termsText: "abc" };
    const ok = await queue.flushNow();
    expect(ok).toBe(true);
    expect(acknowledged.termsText).toBe("abc");
  });

  it("runs three sequential PATCHes when baselines advance from responses", async () => {
    let acknowledged = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      termsText: "t0",
      introText: "",
    });
    let current = { ...acknowledged };
    let patchCalls = 0;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      patch: async (body, fieldBases) => {
        patchCalls += 1;
        if (patchCalls === 1) {
          expect(fieldBases).toEqual({ termsText: "t0" });
        }
        const saved: Record<string, unknown> = { ...acknowledged };
        for (const key of Object.keys(body)) {
          saved[key] = body[key];
        }
        return { ok: true, updatedAt: new Date().toISOString(), saved };
      },
    });

    current = { ...current, termsText: "t1" };
    const ok1 = await queue.flushNow();
    expect(ok1).toBe(true);

    current = { ...current, introText: "intro 1" };
    const ok2 = await queue.flushNow();
    expect(ok2).toBe(true);

    current = { ...current, termsText: "t2" };
    const ok3 = await queue.flushNow();
    expect(ok3).toBe(true);
    expect(patchCalls).toBe(3);
    expect(acknowledged.termsText).toBe("t2");
    expect(acknowledged.introText).toBe("intro 1");
    expect(diffQuoteSavePayload(acknowledged, current)).toBeNull();
  });

  it("skips debounce timer while a PATCH is in flight", async () => {
    let acknowledged = { buyerName: "Buyer", notes: "a" };
    let current = { ...acknowledged };
    let patchCalls = 0;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      patch: async (body) => {
        patchCalls += 1;
        await new Promise((r) => setTimeout(r, 40));
        acknowledged = { ...acknowledged, ...body };
        return { ok: true, saved: {} };
      },
    });

    current = { ...current, notes: "ab" };
    void queue.flushNow();
    await new Promise((r) => setTimeout(r, 5));
    current = { ...current, notes: "abc" };
    queue.scheduleDebounced(200);
    await new Promise((r) => setTimeout(r, 80));
    expect(patchCalls).toBeLessThanOrEqual(2);
    expect(acknowledged.notes).toBe("abc");
  });

  it("does not send a revert PATCH when ack baseline clears reconcile before next dequeue", async () => {
    const start = termsPayload("Net 30", "30 days", "7 working days");
    let acknowledged = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      ...start,
    });
    const staleValidityOnly = termsPayload("Net 30", "291 days", "7 working days");
    let reconciledCommercial: ReturnType<typeof parseCommercialTerms> | null = null;
    let commercialForPayload = parseCommercialTerms(staleValidityOnly.termsText);
    let current = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      ...staleValidityOnly,
    });
    let patchCalls = 0;
    const patchBodies: Record<string, unknown>[] = [];

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => {
        const commercial = reconciledCommercial ?? commercialForPayload;
        return buildQuoteHydrationBaseline({
          ...current,
          ...termsPayload(
            commercial.paymentTerms,
            commercial.validity,
            commercial.delivery
          ),
        });
      },
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      onPatchAcknowledged: ({ sent, serverSaved, commercialFieldBases }) => {
        if (
          typeof sent.termsText !== "string" ||
          typeof serverSaved?.termsText !== "string"
        ) {
          return;
        }
        const local = parseCommercialTerms(current.termsText as string);
        const reconciled = reconcileCommercialTermsFromPatchAck(
          local,
          sent.termsText,
          serverSaved.termsText,
          commercialFieldBases
        );
        if (!reconciled) return;
        reconciledCommercial = reconciled;
      },
      patch: async (body, _fieldBases, commercialFieldBases) => {
        patchCalls += 1;
        patchBodies.push(body);
        expect(commercialFieldBases).toEqual({ validity: "30 days" });
        const serverMerged = termsPayload("Net 291", "291 days", "7 working days");
        return {
          ok: true,
          updatedAt: new Date().toISOString(),
          saved: { ...acknowledged, ...serverMerged },
        };
      },
    });

    const ok = await queue.flushNow();
    expect(ok).toBe(true);
    expect(patchCalls).toBe(1);
    expect(patchBodies).toHaveLength(1);
    expect(commercialForPayload.paymentTerms).toBe("Net 30");
    expect(reconciledCommercial?.paymentTerms).toBe("Net 291");
    const payloadAfter = buildQuoteHydrationBaseline({
      ...current,
      ...termsPayload(
        (reconciledCommercial ?? commercialForPayload).paymentTerms,
        (reconciledCommercial ?? commercialForPayload).validity,
        (reconciledCommercial ?? commercialForPayload).delivery
      ),
    });
    expect(parseCommercialTerms(payloadAfter.termsText as string).paymentTerms).toBe(
      "Net 291"
    );
    expect(diffQuoteSavePayload(acknowledged, payloadAfter)).toBeNull();
  });

  it("does not send a revert PATCH after stale-tab validity edit when server merges payment", async () => {
    const start = termsPayload("Net 30", "30 days", "7 working days");
    let acknowledged = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      ...start,
    });
    const staleValidityOnly = termsPayload("Net 30", "291 days", "7 working days");
    let current = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      ...staleValidityOnly,
    });
    let patchCalls = 0;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      onPatchAcknowledged: ({ sent, serverSaved, commercialFieldBases }) => {
        if (
          typeof sent.termsText !== "string" ||
          typeof serverSaved?.termsText !== "string"
        ) {
          return;
        }
        const local = parseCommercialTerms(current.termsText as string);
        const reconciled = reconcileCommercialTermsFromPatchAck(
          local,
          sent.termsText,
          serverSaved.termsText,
          commercialFieldBases
        );
        if (!reconciled) return;
        current = buildQuoteHydrationBaseline({
          ...current,
          ...termsPayload(
            reconciled.paymentTerms,
            reconciled.validity,
            reconciled.delivery
          ),
        });
      },
      patch: async (body, _fieldBases, commercialFieldBases) => {
        patchCalls += 1;
        expect(patchCalls).toBe(1);
        expect(commercialFieldBases).toEqual({ validity: "30 days" });
        expect(commercialFieldBases).not.toHaveProperty("paymentTerms");
        const serverMerged = termsPayload("Net 291", "291 days", "7 working days");
        return {
          ok: true,
          updatedAt: new Date().toISOString(),
          saved: { ...acknowledged, ...serverMerged },
        };
      },
    });

    const ok = await queue.flushNow();
    expect(ok).toBe(true);
    expect(patchCalls).toBe(1);
    expect(parseCommercialTerms(current.termsText as string).paymentTerms).toBe(
      "Net 291"
    );
    expect(diffQuoteSavePayload(acknowledged, current)).toBeNull();
  });

  it("sends fieldBases with each PATCH", async () => {
    let acknowledged = { buyerName: "Acme", termsText: "old" };
    let current = { ...acknowledged, termsText: "new" };
    let seenBases: Record<string, unknown> | null = null;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "q1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (v) => {
        acknowledged = v;
      },
      patch: async (_body, fieldBases) => {
        seenBases = fieldBases;
        acknowledged = { ...acknowledged, termsText: "new" };
        return { ok: true, saved: {} };
      },
    });

    await queue.flushNow();
    expect(seenBases).toEqual({ termsText: "old" });
  });

  it("coalesces line discount and totals into at most two PATCHes", async () => {
    let acknowledged = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      subtotal: 100,
      gstAmount: 18,
      grandTotal: 118,
      lineItems: [
        {
          sortOrder: 0,
          qty: 1,
          unitPrice: 100,
          discountPercent: 0,
        },
      ],
    });
    let current = { ...acknowledged };
    let patchCalls = 0;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      patch: async (body) => {
        patchCalls += 1;
        const delay = patchCalls === 1 ? 60 : 5;
        await new Promise((r) => setTimeout(r, delay));
        acknowledged = { ...acknowledged, ...body };
        return {
          ok: true,
          updatedAt: new Date().toISOString(),
          saved: { ...acknowledged, ...body },
        };
      },
    });

    current = {
      ...current,
      lineItems: [{ sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 10 }],
      subtotal: 90,
      gstAmount: 16.2,
      grandTotal: 106.2,
    };
    void queue.scheduleDebounced(0);
    await new Promise((r) => setTimeout(r, 70));
    current = {
      ...current,
      subtotal: 90,
      gstAmount: 16.2,
      grandTotal: 106.2,
    };

    const ok = await queue.flushNow();
    expect(ok).toBe(true);
    expect(patchCalls).toBeLessThanOrEqual(2);
    expect(
      (acknowledged.lineItems as { discountPercent: number }[])[0].discountPercent
    ).toBe(10);
    expect(diffQuoteSavePayload(acknowledged, current)).toBeNull();
  });

  it("sends a follow-up PATCH when typing continues during a slow in-flight terms PATCH", async () => {
    let acknowledged = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      ...termsPayload("Against Delivery", "", ""),
    });
    let current = { ...acknowledged };
    let patchCalls = 0;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      patch: async (body) => {
        patchCalls += 1;
        await new Promise((r) => setTimeout(r, 50));
        acknowledged = { ...acknowledged, ...body };
        return {
          ok: true,
          updatedAt: new Date().toISOString(),
          saved: { ...acknowledged, ...body },
        };
      },
    });

    current = { ...current, ...termsPayload("Net 15", "14 days", "") };
    void queue.flushNow();
    await new Promise((r) => setTimeout(r, 10));
    current = { ...current, ...termsPayload("Net 15", "14 days", "10 days") };
    void queue.scheduleDebounced(0);

    const ok = await queue.flushNow();
    expect(ok).toBe(true);
    expect(patchCalls).toBeLessThanOrEqual(2);
    expect(
      parseCommercialTerms(acknowledged.termsText as string).delivery
    ).toBe("10 days");
    expect(diffQuoteSavePayload(acknowledged, current)).toBeNull();
  });

  it("sends the payload from buildPayload at fire time, not values from schedule time", async () => {
    let acknowledged = { buyerName: "Buyer", notes: "start" };
    let current = { ...acknowledged };
    let scheduledNotes: string | undefined;
    let sentNotes: string | undefined;
    let patchCalls = 0;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      patch: async (body) => {
        patchCalls += 1;
        sentNotes = body.notes as string | undefined;
        acknowledged = { ...acknowledged, ...body };
        return { ok: true, saved: {} };
      },
    });

    current = { ...current, notes: "mid" };
    scheduledNotes = current.notes;
    queue.scheduleDebounced(25);
    await new Promise((r) => setTimeout(r, 5));
    current = { ...current, notes: "final" };

    await new Promise((r) => setTimeout(r, 40));
    expect(scheduledNotes).toBe("mid");
    expect(patchCalls).toBe(1);
    expect(sentNotes).toBe("final");
    expect(sentNotes).not.toBe(scheduledNotes);
  });

  it("reports pending work while debouncing or in flight", async () => {
    let acknowledged = { buyerName: "Buyer", notes: "a" };
    let current = { ...acknowledged, notes: "b" };

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      patch: async (body) => {
        await new Promise((r) => setTimeout(r, 30));
        acknowledged = { ...acknowledged, ...body };
        return { ok: true, saved: body };
      },
    });

    queue.scheduleDebounced(50);
    expect(queue.hasPendingWork()).toBe(true);
    const done = queue.flushNow();
    expect(queue.hasPendingWork()).toBe(true);
    await done;
    expect(queue.hasPendingWork()).toBe(false);
  });

  it("coalesces five rapid field edits into at most two PATCHes while one is in flight", async () => {
    let acknowledged = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      buyerCompany: "Co",
      buyerEmail: "",
      buyerPhone: "",
      notes: "",
      introText: "",
      ...termsPayload("Against Delivery", "", ""),
    });
    let current = { ...acknowledged };
    let patchCalls = 0;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      patch: async (body) => {
        patchCalls += 1;
        const delay = patchCalls === 1 ? 80 : 5;
        await new Promise((r) => setTimeout(r, delay));
        acknowledged = { ...acknowledged, ...body };
        return { ok: true, updatedAt: new Date().toISOString(), saved: body };
      },
    });

    current = { ...current, buyerName: "Buyer A" };
    void queue.scheduleDebounced(0);
    await new Promise((r) => setTimeout(r, 5));
    current = { ...current, buyerCompany: "Co 2" };
    current = { ...current, buyerEmail: "a@b.co" };
    current = { ...current, notes: "n1" };
    current = {
      ...current,
      ...termsPayload("Net 15", "14 days", ""),
    };

    const ok = await queue.flushNow();
    expect(ok).toBe(true);
    expect(patchCalls).toBeLessThanOrEqual(2);
    expect(acknowledged.buyerName).toBe("Buyer A");
    expect(acknowledged.buyerCompany).toBe("Co 2");
    expect(acknowledged.buyerEmail).toBe("a@b.co");
    expect(acknowledged.notes).toBe("n1");
    expect(parseCommercialTerms(acknowledged.termsText as string).paymentTerms).toBe(
      "Net 15"
    );
    expect(parseCommercialTerms(acknowledged.termsText as string).validity).toBe(
      "14 days"
    );
    expect(diffQuoteSavePayload(acknowledged, current)).toBeNull();
  });

  it("sends PATCH after discount-style blur flushNow with a pending debounce", async () => {
    let acknowledged = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      lineItems: [{ sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 0 }],
      subtotal: 100,
      gstAmount: 0,
      grandTotal: 100,
    });
    let current = { ...acknowledged };
    let patchCalls = 0;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      patch: async (body) => {
        patchCalls += 1;
        acknowledged = { ...acknowledged, ...body };
        return { ok: true, saved: { ...acknowledged, ...body } };
      },
    });

    current = {
      ...current,
      lineItems: [{ sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 5 }],
      subtotal: 95,
      grandTotal: 95,
    };
    queue.scheduleDebounced(200);
  void queue.flushNow();

    await new Promise((r) => setTimeout(r, 20));
    expect(patchCalls).toBeGreaterThanOrEqual(1);
    expect(
      (acknowledged.lineItems as { discountPercent: number }[])[0].discountPercent
    ).toBe(5);
  });

  it("sends a follow-up PATCH after discount then line edits within 500ms", async () => {
    let acknowledged = buildQuoteHydrationBaseline({
      buyerName: "Buyer",
      lineItems: [{ sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 0, hsnCode: "8421" }],
      subtotal: 100,
      grandTotal: 100,
    });
    let current = { ...acknowledged };
    let patchCalls = 0;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      patch: async (body) => {
        patchCalls += 1;
        const delay = patchCalls === 1 ? 40 : 5;
        await new Promise((r) => setTimeout(r, delay));
        acknowledged = { ...acknowledged, ...body };
        return { ok: true, saved: { ...acknowledged, ...body } };
      },
    });

    current = {
      ...current,
      lineItems: [{ sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 5, hsnCode: "8421" }],
      subtotal: 95,
      grandTotal: 95,
    };
    void queue.flushNow();
    await new Promise((r) => setTimeout(r, 10));
    current = {
      ...current,
      lineItems: [{ sortOrder: 0, qty: 1, unitPrice: 100, discountPercent: 5, hsnCode: "" }],
    };
    queue.scheduleDebounced(100);
    await queue.flushNow();

    expect(patchCalls).toBeGreaterThanOrEqual(1);
    expect(diffQuoteSavePayload(acknowledged, current)).toBeNull();
  });

  it("self-heals when dirty after a drain exits with no timer", async () => {
    let acknowledged = { buyerName: "Buyer", notes: "a" };
    let current = { ...acknowledged, notes: "b" };
    let patchCalls = 0;
    let rejectOnce = true;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      patch: async () => {
        patchCalls += 1;
        if (rejectOnce) {
          rejectOnce = false;
          return { ok: false, status: 500, error: "temporary" };
        }
        acknowledged = { ...acknowledged, notes: "b" };
        return { ok: true, saved: {} };
      },
    });

    const first = queue.flushNow();
    await first;
    await new Promise((r) => setTimeout(r, 15));
    expect(patchCalls).toBeGreaterThanOrEqual(2);
  });

  it("pauses after 409 until the editor schedules again, then sends PATCH", async () => {
    let acknowledged = { buyerName: "Buyer", notes: "a" };
    let current = { ...acknowledged, notes: "b" };
    let patchCalls = 0;
    let conflicts = 0;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => current,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      onExternalConflict: () => {
        conflicts += 1;
      },
      patch: async () => {
        patchCalls += 1;
        if (patchCalls === 1) {
          return { ok: false, status: 409, error: "conflict" };
        }
        acknowledged = { ...acknowledged, notes: "b" };
        return { ok: true, saved: {} };
      },
    });

    await queue.flushNow();
    expect(conflicts).toBe(1);
    expect(patchCalls).toBe(1);
    await new Promise((r) => setTimeout(r, 20));
    expect(patchCalls).toBe(1);

    current = { ...current, notes: "c" };
    await queue.scheduleDebounced(0);
    await new Promise((r) => setTimeout(r, 20));
    expect(patchCalls).toBe(2);
    expect(acknowledged.notes).toBe("c");
  });
});