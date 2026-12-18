import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

vi.mock("@/lib/dashboard/stats-cache", () => ({
  revalidateDashboardStats: vi.fn(),
}));

vi.mock("@/lib/quotes-list-stats-cache", () => ({
  invalidateQuoteListCaches: vi.fn(),
}));

import { prisma } from "@/lib/prisma";
import { mergeQuotePatchWithExisting, persistQuoteFullUpdate } from "@/lib/quote-persist";

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.runIf(hasDatabase)("quote line persist with duplicate sortOrder", () => {
  let quoteId = "";
  const lineIds: string[] = [];
  const sortOrders = [0, 0, 1, 1, 2];

  beforeAll(async () => {
    const quote = await prisma.quote.create({
      data: {
        quoteNumber: `DUP-SORT-${Date.now()}`,
        buyerName: "Buyer",
        termsText: "",
        introText: "",
        closingText: "",
      },
    });
    quoteId = quote.id;
    for (let i = 0; i < sortOrders.length; i += 1) {
      const id = randomUUID();
      lineIds.push(id);
      await prisma.quoteLineItem.create({
        data: {
          id,
          quoteId,
          description: `Line ${i}`,
          qty: 1,
          unit: "nos",
          unitPrice: 100 + i,
          taxRate: 18,
          lineTotal: 100 + i,
          sortOrder: sortOrders[i]!,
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

  async function fetchLines() {
    return prisma.quoteLineItem.findMany({
      where: { quoteId },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
  }

  it("updates line fields by id when existing sortOrders duplicate", async () => {
    const merged = await mergeQuotePatchWithExisting(quoteId, {
      lineItems: lineIds.map((id, index) => ({
        id,
        description: `Updated ${index}`,
        qty: 1,
        unit: "nos",
        unitPrice: 500 + index,
        taxRate: 18,
        sortOrder: index,
      })),
      subtotal: 2500,
      gstAmount: 450,
      grandTotal: 2950,
    });
    expect(merged).not.toBeNull();
    const res = await persistQuoteFullUpdate(quoteId, merged!, { touchLineItems: true });
    expect(res.status).toBe(200);

    const rows = await fetchLines();
    expect(rows).toHaveLength(lineIds.length);
    expect(rows.map((r) => r.sortOrder)).toEqual([0, 1, 2, 3, 4]);
    for (let i = 0; i < lineIds.length; i += 1) {
      const row = rows.find((r) => r.id === lineIds[i]);
      expect(row).toBeDefined();
      expect(Number(row!.unitPrice)).toBe(500 + i);
      expect(row!.description).toBe(`Updated ${i}`);
    }
  });

  it("persists line reorder via sortOrder indices", async () => {
    const reordered = [lineIds[2]!, lineIds[0]!, lineIds[4]!, lineIds[1]!, lineIds[3]!];
    const merged = await mergeQuotePatchWithExisting(quoteId, {
      lineItems: reordered.map((id, index) => ({
        id,
        description: `Row ${index}`,
        qty: 1,
        unit: "nos",
        unitPrice: 10 * (index + 1),
        taxRate: 18,
        sortOrder: index,
      })),
      subtotal: 150,
      gstAmount: 27,
      grandTotal: 177,
    });
    const res = await persistQuoteFullUpdate(quoteId, merged!, { touchLineItems: true });
    expect(res.status).toBe(200);

    const rows = await fetchLines();
    expect(rows.map((r) => r.id)).toEqual(reordered);
    expect(rows.map((r) => r.sortOrder)).toEqual([0, 1, 2, 3, 4]);
  });

  it("repeated identical PATCHes do not duplicate rows", async () => {
    const rows = await fetchLines();
    const body = {
      lineItems: rows.map((row, index) => ({
        id: row.id,
        description: row.description,
        qty: Number(row.qty),
        unit: row.unit,
        unitPrice: Number(row.unitPrice),
        taxRate: Number(row.taxRate),
        sortOrder: index,
      })),
      subtotal: 150,
      gstAmount: 27,
      grandTotal: 177,
    };
    const merged = await mergeQuotePatchWithExisting(quoteId, body);
    await persistQuoteFullUpdate(quoteId, merged!, { touchLineItems: true });
    await persistQuoteFullUpdate(quoteId, merged!, { touchLineItems: true });
    const after = await fetchLines();
    expect(after).toHaveLength(lineIds.length);
  });

  it("deletes omitted line rows when PATCH sends fewer lines", async () => {
    const rows = await fetchLines();
    expect(rows.length).toBe(lineIds.length);
    const omitId = lineIds[1]!;
    const trimmed = rows
      .filter((r) => r.id !== omitId)
      .map((row, index) => ({
        id: row.id,
        description: row.description,
        qty: Number(row.qty),
        unit: row.unit,
        unitPrice: Number(row.unitPrice),
        taxRate: Number(row.taxRate),
        sortOrder: index,
      }));
    const merged = await mergeQuotePatchWithExisting(quoteId, {
      lineItems: trimmed,
      subtotal: 150,
      gstAmount: 27,
      grandTotal: 177,
    });
    const res = await persistQuoteFullUpdate(quoteId, merged!, { touchLineItems: true });
    expect(res.status).toBe(200);
    const after = await fetchLines();
    expect(after).toHaveLength(lineIds.length - 1);
    expect(after.find((r) => r.id === omitId)).toBeUndefined();
    expect(new Set(after.map((r) => r.id)).size).toBe(after.length);
  });

  it("delete one line while editing another in same PATCH", async () => {
    const rows = await fetchLines();
    const targetId = rows[0]!.id;
    const omitId = rows[2]!.id;
    const patchLines = rows
      .filter((r) => r.id !== omitId)
      .map((row, index) => ({
        id: row.id,
        description: row.id === targetId ? "Edited first line" : row.description,
        qty: Number(row.qty),
        unit: row.unit,
        unitPrice: row.id === targetId ? 999 : Number(row.unitPrice),
        taxRate: Number(row.taxRate),
        sortOrder: index,
      }));
    const merged = await mergeQuotePatchWithExisting(quoteId, {
      lineItems: patchLines,
      subtotal: 150,
      gstAmount: 27,
      grandTotal: 177,
    });
    const res = await persistQuoteFullUpdate(quoteId, merged!, { touchLineItems: true });
    expect(res.status).toBe(200);
    const after = await fetchLines();
    expect(after).toHaveLength(rows.length - 1);
    expect(after.find((r) => r.id === omitId)).toBeUndefined();
    const edited = after.find((r) => r.id === targetId);
    expect(edited?.description).toBe("Edited first line");
    expect(Number(edited?.unitPrice)).toBe(999);
  });
});

describe.runIf(hasDatabase)("quote buyerGstin clear", () => {
  let quoteId = "";

  beforeAll(async () => {
    const quote = await prisma.quote.create({
      data: {
        quoteNumber: `GSTIN-CLR-${Date.now()}`,
        buyerName: "Buyer",
        buyerGstin: "27AAAAA0000A1Z5",
        termsText: "",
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
  });

  it("clears buyerGstin on scalar and full persist paths", async () => {
    const { patchQuoteScalarsOnly } = await import("@/lib/quote-persist");
    const scalar = await patchQuoteScalarsOnly(quoteId, { buyerGstin: "" });
    expect(scalar.status).toBe(200);
    let row = await prisma.quote.findUniqueOrThrow({ where: { id: quoteId } });
    expect(row.buyerGstin).toBe("");

    await prisma.quote.update({
      where: { id: quoteId },
      data: { buyerGstin: "29AAAAA0000A1Z5" },
    });
    const merged = await mergeQuotePatchWithExisting(quoteId, {
      buyerGstin: "",
      subtotal: 0,
      gstAmount: 0,
      grandTotal: 0,
    });
    const full = await persistQuoteFullUpdate(quoteId, merged!, { touchLineItems: false });
    expect(full.status).toBe(200);
    row = await prisma.quote.findUniqueOrThrow({ where: { id: quoteId } });
    expect(row.buyerGstin).toBe("");
  });
});

describe.runIf(hasDatabase)("quote line reorder with Prisma cuid ids", () => {
  let quoteId = "";
  let domeId = "";
  let dvrId = "";

  beforeAll(async () => {
    const quote = await prisma.quote.create({
      data: {
        quoteNumber: `CUID-REORDER-${Date.now()}`,
        buyerName: "Buyer",
        termsText: "",
        introText: "",
        closingText: "",
        lineItems: {
          create: [
            {
              description: "2MP Dome Camera",
              aliasName: "2MP Dome Camera",
              qty: 1,
              unit: "nos",
              unitPrice: 100,
              taxRate: 18,
              lineTotal: 100,
              sortOrder: 0,
            },
            {
              description: "8CH HD DVR",
              aliasName: "8CH HD DVR",
              qty: 1,
              unit: "nos",
              unitPrice: 200,
              taxRate: 18,
              lineTotal: 200,
              sortOrder: 1,
            },
          ],
        },
      },
      include: { lineItems: { orderBy: { sortOrder: "asc" } } },
    });
    quoteId = quote.id;
    domeId = quote.lineItems[0]!.id;
    dvrId = quote.lineItems[1]!.id;
    expect(domeId).toMatch(/^c/i);
  });

  afterAll(async () => {
    if (quoteId) {
      await prisma.quote.delete({ where: { id: quoteId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("persists display order when PATCH includes cuid line ids (editor autosave shape)", async () => {
    const reordered = [dvrId, domeId];
    const merged = await mergeQuotePatchWithExisting(quoteId, {
      lineItems: reordered.map((id, index) => ({
        id,
        description: index === 0 ? "8CH HD DVR" : "2MP Dome Camera",
        aliasName: index === 0 ? "8CH HD DVR" : "2MP Dome Camera",
        qty: 1,
        unit: "nos",
        unitPrice: index === 0 ? 200 : 100,
        taxRate: 18,
        sortOrder: index,
      })),
      subtotal: 300,
      gstAmount: 54,
      grandTotal: 354,
    });
    const res = await persistQuoteFullUpdate(quoteId, merged!, { touchLineItems: true });
    expect(res.status).toBe(200);

    const rows = await prisma.quoteLineItem.findMany({
      where: { quoteId },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
    expect(rows.map((r) => r.id)).toEqual(reordered);
    expect(rows.map((r) => r.aliasName)).toEqual(["8CH HD DVR", "2MP Dome Camera"]);
  });
});