import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

vi.mock("@/lib/dashboard/stats-cache", () => ({
  revalidateDashboardStats: vi.fn(),
}));

vi.mock("@/lib/quotes-list-stats-cache", () => ({
  invalidateQuoteListCaches: vi.fn(),
}));

import { prisma } from "@/lib/prisma";
import { persistQuoteFullUpdate } from "@/lib/quote-persist";

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.runIf(hasDatabase)("quote line upsert query count", () => {
  let quoteId = "";
  const lineIds: string[] = [];

  beforeAll(async () => {
    const quote = await prisma.quote.create({
      data: {
        quoteNumber: `Q-UPSERT-COUNT-${Date.now()}`,
        buyerName: "Buyer",
        termsText: "",
        introText: "",
        closingText: "",
      },
    });
    quoteId = quote.id;
    for (let i = 0; i < 8; i += 1) {
      const id = randomUUID();
      lineIds.push(id);
      await prisma.quoteLineItem.create({
        data: {
          id,
          quoteId,
          description: `Line ${i}`,
          qty: 1,
          unit: "nos",
          unitPrice: 10 * (i + 1),
          taxRate: 18,
          lineTotal: 10 * (i + 1),
          sortOrder: i,
        },
      });
    }
  });

  afterAll(async () => {
    if (quoteId) {
      await prisma.quote.delete({ where: { id: quoteId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  async function countQueries(run: () => Promise<unknown>) {
    let count = 0;
    const handler = () => {
      count += 1;
    };
    // @ts-expect-error prisma $on query event in tests
    prisma.$on("query", handler);
    try {
      await run();
    } finally {
      // @ts-expect-error prisma $off
      prisma.$off("query", handler);
    }
    return count;
  }

  function linePatchBody(lineCount: number) {
    const lineItems = lineIds.slice(0, lineCount).map((id, i) => ({
      id,
      description: `Line ${i}`,
      qty: i + 2,
      unit: "nos",
      unitPrice: 10 * (i + 1),
      taxRate: 18,
      sortOrder: i,
    }));
    const subtotal = lineItems.reduce((s, l) => s + l.qty * l.unitPrice, 0);
    const gstAmount = Math.round(subtotal * 0.18 * 100) / 100;
    return {
      lineItems,
      subtotal,
      gstAmount,
      grandTotal: subtotal + gstAmount,
    };
  }

  it("uses a constant number of DB queries for 1 vs many line upserts", async () => {
    const one = await countQueries(() =>
      persistQuoteFullUpdate(quoteId, linePatchBody(1), { touchLineItems: true })
    );
    const many = await countQueries(() =>
      persistQuoteFullUpdate(quoteId, linePatchBody(8), { touchLineItems: true })
    );
    expect(one).toBeGreaterThan(0);
    expect(many).toBe(one);
  });
});