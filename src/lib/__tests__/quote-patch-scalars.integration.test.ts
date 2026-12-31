import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const invalidateQuoteListCaches = vi.fn();

vi.mock("@/lib/dashboard/stats-cache", () => ({
  revalidateDashboardStats: () => {},
}));

vi.mock("@/lib/quotes-list-stats-cache", () => ({
  invalidateQuoteListCaches: (...args: unknown[]) => invalidateQuoteListCaches(...args),
}));

import {
  composeCommercialTerms,
  parseCommercialTerms,
} from "@/lib/quote-commercial";
import { prisma } from "@/lib/prisma";
import { patchQuoteScalarsOnly } from "@/lib/quote-persist";

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.runIf(hasDatabase)("patchQuoteScalarsOnly integration", () => {
  let quoteId = "";
  const quoteNumber = `AUTOSAVE-INT-${Date.now()}`;

  beforeAll(async () => {
    const quote = await prisma.quote.create({
      data: {
        quoteNumber,
        buyerName: "Integration Buyer",
        termsText: "Terms A",
        introText: "",
        closingText: "",
      },
    });
    quoteId = quote.id;
  });

  afterAll(async () => {
    if (quoteId) {
      await prisma.quote.delete({ where: { id: quoteId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  async function patchScalar(
    body: Record<string, unknown>,
    fieldBases: Record<string, unknown>,
    commercialFieldBases?: Record<string, string>
  ) {
    const res = await patchQuoteScalarsOnly(quoteId, {
      ...body,
      fieldBases,
      ...(commercialFieldBases ? { commercialFieldBases } : {}),
    } as Parameters<typeof patchQuoteScalarsOnly>[1]);
    const json = await res.json();
    return { status: res.status, json };
  }

  it("allows three sequential scalar PATCHes with field-level bases", async () => {
    let ack = {
      termsText: "Terms A",
      introText: "",
      buyerName: "Integration Buyer",
    };

    const first = await patchScalar(
      { termsText: "Terms B" },
      { termsText: ack.termsText }
    );
    expect(first.status).toBe(200);
    expect(first.json.termsText).toBe("Terms B");
    ack = { ...ack, termsText: first.json.termsText as string };

    const second = await patchScalar(
      { introText: "Intro B" },
      { introText: ack.introText }
    );
    expect(second.status).toBe(200);
    expect(second.json.introText).toBe("Intro B");
    ack = { ...ack, introText: second.json.introText as string };

    const third = await patchScalar(
      { termsText: "Terms C" },
      { termsText: ack.termsText }
    );
    expect(third.status).toBe(200);
    expect(third.json.termsText).toBe("Terms C");
  });

  it("merges payment and validity from separate tabs via commercialFieldBases", async () => {
    const base = composeCommercialTerms({
      paymentTerms: "Against Delivery",
      validity: "",
      delivery: "",
      extra: [],
    });
    const dbBefore = await prisma.quote.findUniqueOrThrow({
      where: { id: quoteId },
      select: { termsText: true },
    });
    const reset = await patchScalar(
      { termsText: base },
      { termsText: dbBefore.termsText }
    );
    expect(reset.status).toBe(200);

    const paymentTerms = composeCommercialTerms({
      paymentTerms: "Net 152",
      validity: "",
      delivery: "",
      extra: [],
    });
    const pay = await patchScalar(
      { termsText: paymentTerms },
      { termsText: base },
      { paymentTerms: "Against Delivery" }
    );
    expect(pay.status).toBe(200);

    const validityTerms = composeCommercialTerms({
      paymentTerms: "Net 152",
      validity: "21 days",
      delivery: "",
      extra: [],
    });
    const row = await prisma.quote.findUniqueOrThrow({
      where: { id: quoteId },
      select: { termsText: true },
    });
    const valid = await patchScalar(
      { termsText: validityTerms },
      { termsText: row.termsText },
      { validity: "" }
    );
    expect(valid.status).toBe(200);
    const merged = parseCommercialTerms(valid.json.termsText as string);
    expect(merged.paymentTerms).toBe("Net 152");
    expect(merged.validity).toBe("21 days");
  });

  it("keeps payment from tab A when tab B only updates validity with stale payment", async () => {
    const net30Base = composeCommercialTerms({
      paymentTerms: "Net 30",
      validity: "",
      delivery: "",
      extra: [],
    });
    const reset = await patchScalar(
      { termsText: net30Base },
      {
        termsText: (
          await prisma.quote.findUniqueOrThrow({
            where: { id: quoteId },
            select: { termsText: true },
          })
        ).termsText,
      }
    );
    expect(reset.status).toBe(200);

    const net251 = composeCommercialTerms({
      paymentTerms: "Net 251",
      validity: "",
      delivery: "",
      extra: [],
    });
    const tabA = await patchScalar(
      { termsText: net251 },
      { termsText: net30Base },
      { paymentTerms: "Net 30" }
    );
    expect(tabA.status).toBe(200);
    expect(parseCommercialTerms(tabA.json.termsText as string).paymentTerms).toBe(
      "Net 251"
    );

    const row = await prisma.quote.findUniqueOrThrow({
      where: { id: quoteId },
      select: { termsText: true },
    });
    const staleValidityPatch = composeCommercialTerms({
      paymentTerms: "Net 30",
      validity: "200",
      delivery: "",
      extra: [],
    });
    const tabB = await patchScalar(
      { termsText: staleValidityPatch },
      { termsText: row.termsText },
      { validity: "" }
    );
    expect(tabB.status).toBe(200);
    const merged = parseCommercialTerms(tabB.json.termsText as string);
    expect(merged.paymentTerms).toBe("Net 251");
    expect(merged.validity).toBe("200");
  });

  it("returns 409 when two tabs edit the same commercial sub-field", async () => {
    const base = composeCommercialTerms({
      paymentTerms: "Net 30",
      validity: "",
      delivery: "",
      extra: [],
    });
    const dbBefore = await prisma.quote.findUniqueOrThrow({
      where: { id: quoteId },
      select: { termsText: true },
    });
    const reset = await patchScalar(
      { termsText: base },
      { termsText: dbBefore.termsText }
    );
    expect(reset.status).toBe(200);

    const tabPayment = composeCommercialTerms({
      paymentTerms: "Net 45",
      validity: "",
      delivery: "",
      extra: [],
    });
  const ok = await patchScalar(
      { termsText: tabPayment },
      { termsText: base },
      { paymentTerms: "Net 30" }
    );
    expect(ok.status).toBe(200);

    const row = await prisma.quote.findUniqueOrThrow({
      where: { id: quoteId },
      select: { termsText: true },
    });
    const stale = composeCommercialTerms({
      paymentTerms: "Net 99",
      validity: "",
      delivery: "",
      extra: [],
    });
    const conflict = await patchScalar(
      { termsText: stale },
      { termsText: row.termsText },
      { paymentTerms: "Net 30" }
    );
    expect(conflict.status).toBe(409);
    expect(conflict.json.code).toBe("conflict");
  });

  it("merges an alternate client on another field but conflicts on stale base", async () => {
    const row = await prisma.quote.findUniqueOrThrow({
      where: { id: quoteId },
      select: { closingText: true, buyerName: true },
    });

    const merge = await patchScalar(
      { closingText: "Closing from client 2" },
      { closingText: "" }
    );
    expect(merge.status).toBe(200);

    const conflict = await patchScalar(
      { buyerName: "Changed" },
      { buyerName: "Wrong stale base" }
    );
    expect(conflict.status).toBe(409);
    expect(conflict.json.code).toBe("conflict");
    expect(row.buyerName).toBe("Integration Buyer");
  });
});