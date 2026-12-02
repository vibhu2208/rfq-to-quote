import { describe, expect, it } from "vitest";
import {
  QuotePatchSaveQueue,
  isOwnTabQuoteConflict,
} from "@/lib/quote-patch-save-queue";
import {
  composeCommercialTerms,
  parseCommercialTerms,
} from "@/lib/quote-commercial";
import { diffQuoteSavePayload } from "@/lib/quote-save-patch";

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

describe("isOwnTabQuoteConflict", () => {
  it("detects when the server already has this tab's latest save", () => {
    const tabAt = "2026-01-02T12:00:00.000Z";
    expect(isOwnTabQuoteConflict("2026-01-02T11:00:00.000Z", tabAt, tabAt)).toBe(
      true
    );
    expect(
      isOwnTabQuoteConflict("2026-01-02T11:00:00.000Z", tabAt, undefined)
    ).toBe(false);
  });
});

describe("QuotePatchSaveQueue", () => {
  it("persists three rapid term field edits with one in flight and no 409", async () => {
    let serverUpdatedAt = "2026-01-01T00:00:00.000Z";
    let acknowledged = {
      buyerName: "Buyer",
      termsText: composeCommercialTerms({
        paymentTerms: "Against Delivery",
        validity: "",
        delivery: "",
        extra: [],
      }),
    };
    let sentBaseline: Record<string, unknown> | null = { ...acknowledged };
    let target = { ...acknowledged };
    let maxInFlight = 0;
    let inFlight = 0;
    let saw409 = false;
    let lastReceived = serverUpdatedAt;

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => target,
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      getSentBaseline: () => sentBaseline,
      setSentBaseline: (value) => {
        sentBaseline = value;
      },
      getUpdatedAt: () => serverUpdatedAt,
      setUpdatedAt: (value) => {
        serverUpdatedAt = value;
      },
      getLastReceivedUpdatedAt: () => lastReceived,
      setLastReceivedUpdatedAt: (value) => {
        lastReceived = value;
      },
      refetchUpdatedAt: async () => serverUpdatedAt,
      patch: async (body) => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 8));
        const expected = body.expectedUpdatedAt as string | undefined;
        if (expected && expected !== serverUpdatedAt) {
          saw409 = true;
          inFlight -= 1;
          return {
            ok: false,
            status: 409,
            serverUpdatedAt,
          };
        }
        if (typeof body.termsText === "string") {
          acknowledged = { ...acknowledged, termsText: body.termsText };
        }
        serverUpdatedAt = new Date(Date.parse(serverUpdatedAt) + 1000).toISOString();
        inFlight -= 1;
        return { ok: true, updatedAt: serverUpdatedAt, saved: acknowledged };
      },
    });

    const steps = [
      termsPayload("Net 15", "", ""),
      termsPayload("Net 15", "14 days", ""),
      termsPayload("Net 15", "14 days", "10 days"),
    ];

    const waits: Promise<boolean>[] = [];
    for (const step of steps) {
      target = { ...target, ...step };
      waits.push(queue.enqueue());
    }
    const results = await Promise.all(waits);
    expect(results.every(Boolean)).toBe(true);
    expect(maxInFlight).toBe(1);
    expect(saw409).toBe(false);
    expect(
      parseCommercialTerms(acknowledged.termsText as string).delivery
    ).toBe("10 days");
    expect(diffQuoteSavePayload(acknowledged, target)).toBeNull();
  });

  it("keeps the latest value when the first response is slow", async () => {
    let serverUpdatedAt = "2026-01-01T00:00:00.000Z";
    let acknowledged = { buyerName: "Buyer", termsText: "base" };
    let sentBaseline: Record<string, unknown> | null = { ...acknowledged };
    let firstDelayMs = 40;
    let currentTerms = "a";

    const queue = new QuotePatchSaveQueue({
      quoteId: () => "quote_1",
      buildPayload: () => ({
        ...acknowledged,
        termsText: currentTerms,
      }),
      getAcknowledgedBaseline: () => acknowledged,
      setAcknowledgedBaseline: (value) => {
        acknowledged = value;
      },
      getSentBaseline: () => sentBaseline,
      setSentBaseline: (value) => {
        sentBaseline = value;
      },
      getUpdatedAt: () => serverUpdatedAt,
      setUpdatedAt: (value) => {
        serverUpdatedAt = value;
      },
      getLastReceivedUpdatedAt: () => serverUpdatedAt,
      setLastReceivedUpdatedAt: (value) => {
        serverUpdatedAt = value;
      },
      refetchUpdatedAt: async () => serverUpdatedAt,
      patch: async (body) => {
        const delay = firstDelayMs;
        firstDelayMs = 0;
        await new Promise((r) => setTimeout(r, delay));
        if (typeof body.termsText === "string") {
          acknowledged = { ...acknowledged, termsText: body.termsText };
        }
        serverUpdatedAt = new Date(Date.parse(serverUpdatedAt) + 1000).toISOString();
        return { ok: true, updatedAt: serverUpdatedAt, saved: acknowledged };
      },
    });

    currentTerms = "a";
    const waits: Promise<boolean>[] = [queue.enqueue()];
    await new Promise((r) => setTimeout(r, 5));
    currentTerms = "ab";
    waits.push(queue.enqueue());
    currentTerms = "abc";
    waits.push(queue.enqueue());
    const results = await Promise.all(waits);
    expect(results.every(Boolean)).toBe(true);
    expect(acknowledged.termsText).toBe("abc");
    expect(
      diffQuoteSavePayload(acknowledged, { ...acknowledged, termsText: currentTerms })
    ).toBeNull();
  });
});