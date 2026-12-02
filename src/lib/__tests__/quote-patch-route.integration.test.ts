import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";

vi.mock("@/lib/dashboard/stats-cache", () => ({
  revalidateDashboardStats: () => {},
}));

vi.mock("@/lib/api", () => ({
  requireSession: vi.fn(async () => ({
    session: { user: { id: "integration-user" } },
    error: null,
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