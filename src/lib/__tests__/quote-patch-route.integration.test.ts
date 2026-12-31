import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";

vi.mock("@/lib/dashboard/stats-cache", () => ({
  revalidateDashboardStats: () => {},
}));

vi.mock("@/lib/quotes-list-stats-cache", () => ({
  invalidateQuoteListCaches: () => {},
}));

vi.mock("@/lib/api", () => ({
  requireSession: vi.fn(async () => ({
    session: { user: { id: "integration-user" } },
    error: null,
  })),
}));

vi.mock("@/lib/access/scope", () => ({
  getAccessScope: vi.fn(async () => ({
    userId: "integration-user",
    organisationId: "org-1",
    canViewAllQuotes: true,
  })),
}));

import { prisma } from "@/lib/prisma";
import { PATCH } from "@/app/api/quotes/[id]/route";
import {
  composeCommercialTerms,
  parseCommercialTerms,
} from "@/lib/quote-commercial";

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.runIf(hasDatabase)("PATCH /api/quotes/[id] with line items", () => {
  let quoteId = "";
  let lineId = "";
  let termsBaseline = "";
  const quoteNumber = `PATCH-ROUTE-${Date.now()}`;

  beforeAll(async () => {
    lineId = randomUUID();
    termsBaseline = composeCommercialTerms({
      paymentTerms: "Against Delivery",
      validity: "",
      delivery: "",
      extra: [],
    });
    const quote = await prisma.quote.create({
      data: {
        quoteNumber,
        buyerName: "Route Buyer",
        termsText: termsBaseline,
        introText: "",
        closingText: "",
      },
    });
    quoteId = quote.id;
    await prisma.quoteLineItem.create({
      data: {
        id: lineId,
        quoteId,
        description: "Widget",
        qty: 2,
        unit: "nos",
        unitPrice: 100,
        taxRate: 18,
        lineTotal: 200,
        sortOrder: 0,
      },
    });
  });

  afterAll(async () => {
    if (quoteId) {
      await prisma.quote.delete({ where: { id: quoteId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  async function patchQuote(body: Record<string, unknown>) {
    const req = new NextRequest(`http://localhost/api/quotes/${quoteId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const res = await PATCH(req, { params: Promise.resolve({ id: quoteId }) });
    const json = await res.json();
    return { status: res.status, json };
  }

  it("PATCHes a term field on a quote that already has lines", async () => {
    const nextTerms = composeCommercialTerms({
      paymentTerms: "Net 30",
      validity: "",
      delivery: "",
      extra: [],
    });
    const first = await patchQuote({
      termsText: nextTerms,
      fieldBases: { termsText: termsBaseline },
    });
    expect(first.status).toBe(200);
    expect(parseCommercialTerms(first.json.termsText as string).paymentTerms).toBe(
      "Net 30"
    );
    termsBaseline = first.json.termsText as string;

    const rows = await prisma.quoteLineItem.findMany({
      where: { quoteId },
      orderBy: { sortOrder: "asc" },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe(lineId);
  });

  it("PATCHes line qty via money fields without duplicate line ids", async () => {
    const row = await prisma.quoteLineItem.findFirstOrThrow({ where: { quoteId } });
    const second = await patchQuote({
      lineItems: [
        {
          productId: row.productId,
          description: row.description,
          aliasName: row.aliasName,
          qty: 5,
          unit: row.unit,
          unitPrice: Number(row.unitPrice),
          taxRate: Number(row.taxRate),
          sortOrder: row.sortOrder,
        },
      ],
      subtotal: 500,
      gstAmount: 90,
      grandTotal: 590,
    });
    expect(second.status).toBe(200);

    const updated = await prisma.quoteLineItem.findFirstOrThrow({
      where: { quoteId },
    });
    expect(Number(updated.qty)).toBe(5);
    expect(updated.id).toBe(lineId);
  });

  it("keeps tab A payment when tab B PATCHes validity with stale payment (no commercialFieldBases)", async () => {
    const net30Base = composeCommercialTerms({
      paymentTerms: "Net 30",
      validity: "",
      delivery: "",
      extra: [],
    });
    await patchQuote({ termsText: net30Base, fieldBases: { termsText: termsBaseline } });
    termsBaseline = net30Base;

    const tabAPayment = composeCommercialTerms({
      paymentTerms: "Net 271",
      validity: "",
      delivery: "",
      extra: [],
    });
    const tabA = await patchQuote({
      termsText: tabAPayment,
      fieldBases: { termsText: net30Base },
      commercialFieldBases: { paymentTerms: "Net 30" },
    });
    expect(tabA.status).toBe(200);

    const staleValidityOnly = composeCommercialTerms({
      paymentTerms: "Net 30",
      validity: "271 days",
      delivery: "",
      extra: [],
    });
    const tabB = await patchQuote({
      termsText: staleValidityOnly,
      fieldBases: { termsText: net30Base },
    });
    expect(tabB.status).toBe(200);
    const merged = parseCommercialTerms(tabB.json.termsText as string);
    expect(merged.paymentTerms).toBe("Net 271");
    expect(merged.validity).toBe("271 days");
    termsBaseline = tabB.json.termsText as string;
  });

  it("keeps tab A validity when tab B PATCHes payment with stale validity", async () => {
    const base = composeCommercialTerms({
      paymentTerms: "Net 30",
      validity: "14 days",
      delivery: "",
      extra: [],
    });
    await patchQuote({ termsText: base, fieldBases: { termsText: termsBaseline } });
    termsBaseline = base;

    const tabAValidity = composeCommercialTerms({
      paymentTerms: "Net 30",
      validity: "271 days",
      delivery: "",
      extra: [],
    });
    const tabA = await patchQuote({
      termsText: tabAValidity,
      fieldBases: { termsText: base },
      commercialFieldBases: { validity: "14 days" },
    });
    expect(tabA.status).toBe(200);

    const stalePayment = composeCommercialTerms({
      paymentTerms: "Net 271",
      validity: "14 days",
      delivery: "",
      extra: [],
    });
    const tabB = await patchQuote({
      termsText: stalePayment,
      fieldBases: { termsText: base },
    });
    expect(tabB.status).toBe(200);
    const merged = parseCommercialTerms(tabB.json.termsText as string);
    expect(merged.validity).toBe("271 days");
    expect(merged.paymentTerms).toBe("Net 271");
    termsBaseline = tabB.json.termsText as string;
  });

  it("terms edit in one tab and line qty in the other do not clobber each other", async () => {
    const base = composeCommercialTerms({
      paymentTerms: "Against Delivery",
      validity: "",
      delivery: "",
      extra: [],
    });
    await patchQuote({ termsText: base, fieldBases: { termsText: termsBaseline } });

    const tabAPayment = composeCommercialTerms({
      paymentTerms: "Net 99",
      validity: "",
      delivery: "",
      extra: [],
    });
    const pay = await patchQuote({
      termsText: tabAPayment,
      fieldBases: { termsText: base },
      commercialFieldBases: { paymentTerms: "Against Delivery" },
    });
    expect(pay.status).toBe(200);

    const row = await prisma.quoteLineItem.findFirstOrThrow({ where: { quoteId } });
    const qtyPatch = await patchQuote({
      lineItems: [
        {
          productId: row.productId,
          description: row.description,
          aliasName: row.aliasName,
          qty: 9,
          unit: row.unit,
          unitPrice: Number(row.unitPrice),
          taxRate: Number(row.taxRate),
          sortOrder: row.sortOrder,
        },
      ],
      subtotal: 900,
      gstAmount: 162,
      grandTotal: 1062,
    });
    expect(qtyPatch.status).toBe(200);

    const quote = await prisma.quote.findUniqueOrThrow({
      where: { id: quoteId },
      select: { termsText: true },
    });
    expect(parseCommercialTerms(quote.termsText).paymentTerms).toBe("Net 99");
    const line = await prisma.quoteLineItem.findFirstOrThrow({ where: { quoteId } });
    expect(Number(line.qty)).toBe(9);
    expect(line.id).toBe(lineId);
  });

  it("returns 400 when line qty or sell price is negative", async () => {
    const row = await prisma.quoteLineItem.findFirstOrThrow({ where: { quoteId } });
    const badQty = await patchQuote({
      lineItems: [
        {
          productId: row.productId,
          description: row.description,
          aliasName: row.aliasName,
          qty: -1,
          unit: row.unit,
          unitPrice: Number(row.unitPrice),
          taxRate: Number(row.taxRate),
          sortOrder: row.sortOrder,
        },
      ],
    });
    expect(badQty.status).toBe(400);
    expect(JSON.stringify(badQty.json)).toMatch(/greater than 0/i);

    const badPrice = await patchQuote({
      lineItems: [
        {
          productId: row.productId,
          description: row.description,
          aliasName: row.aliasName,
          qty: Number(row.qty),
          unit: row.unit,
          unitPrice: -50,
          taxRate: Number(row.taxRate),
          sortOrder: row.sortOrder,
        },
      ],
    });
    expect(badPrice.status).toBe(400);
    expect(JSON.stringify(badPrice.json)).toMatch(/cannot be negative/i);
  });

  it("two concurrent PATCHes with identical line payloads never return 500", async () => {
    const row = await prisma.quoteLineItem.findFirstOrThrow({ where: { quoteId } });
    const body = {
      lineItems: [
        {
          id: lineId,
          productId: row.productId,
          description: row.description,
          aliasName: row.aliasName,
          qty: Number(row.qty),
          unit: row.unit,
          unitPrice: Number(row.unitPrice),
          taxRate: Number(row.taxRate),
          sortOrder: row.sortOrder,
        },
      ],
    };
    const [a, b] = await Promise.all([
      patchQuote(body),
      patchQuote(body),
    ]);
    expect(a.status).not.toBe(500);
    expect(b.status).not.toBe(500);
    expect([200, 409]).toContain(a.status);
    expect([200, 409]).toContain(b.status);
    const rows = await prisma.quoteLineItem.findMany({ where: { quoteId } });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe(lineId);
  });

  it("PATCHes another scalar after a line update", async () => {
    const third = await patchQuote({
      introText: "Updated intro",
      fieldBases: { introText: "" },
    });
    expect(third.status).toBe(200);
    expect(third.json.introText).toBe("Updated intro");

    const stillThere = await prisma.quoteLineItem.count({ where: { quoteId, id: lineId } });
    expect(stillThere).toBe(1);
  });
});