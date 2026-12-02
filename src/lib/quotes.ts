import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export function formatNextQuoteNumber(
  prefix: string,
  maxSuffix: number | null | undefined
): string {
  const seq = (maxSuffix ?? 0) + 1;
  return `${prefix}${String(seq).padStart(4, "0")}`;
}

type QuoteNumberClient = Prisma.TransactionClient | typeof prisma;

export function quoteNumberYearUpperBound(prefix: string): string {
  const match = /^Q-(\d{4})-$/.exec(prefix);
  if (!match) return `${prefix}\uffff`;
  const year = Number(match[1]);
  return `Q-${year + 1}-`;
}

export function quoteNumberSuffix(quoteNumber: string): number | null {
  const match = /(\d{4})$/.exec(quoteNumber.trim());
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) ? n : null;
}

/** Index-friendly: range on quoteNumber, no MAX scan over CAST(RIGHT(...)). */
async function maxQuoteSuffixForPrefix(
  client: QuoteNumberClient,
  prefix: string
): Promise<number | null> {
  const upper = quoteNumberYearUpperBound(prefix);
  const rows = await client.$queryRaw<{ quoteNumber: string }[]>`
    SELECT "quoteNumber"
    FROM "Quote"
    WHERE "quoteNumber" >= ${prefix} AND "quoteNumber" < ${upper}
    ORDER BY "quoteNumber" DESC
    LIMIT 1
  `;
  if (!rows[0]?.quoteNumber) return null;
  return quoteNumberSuffix(rows[0].quoteNumber);
}

export async function nextQuoteNumber(
  tx?: Prisma.TransactionClient
): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `Q-${year}-`;
  const client = tx ?? prisma;
  const maxSuffix = await maxQuoteSuffixForPrefix(client, prefix);
  return formatNextQuoteNumber(prefix, maxSuffix);
}

export function decimalToNumber(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  if (typeof v === "string") return Number(v);
  if (typeof v === "object" && v !== null && "toNumber" in v) {
    return (v as { toNumber: () => number }).toNumber();
  }
  return Number(v);
}

export function makeQuoteThreadRef(quoteNumber: string): string {
  return `QREF-${quoteNumber}`;
}
