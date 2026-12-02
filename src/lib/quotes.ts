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

/** Single-row counter — must run inside the persist transaction when `tx` is passed. */
async function allocateQuoteNumberFromCounter(
  client: QuoteNumberClient,
  year: number
): Promise<string> {
  const prefix = `Q-${year}-`;
  const rows = await client.$queryRaw<{ lastValue: number }[]>`
    INSERT INTO "QuoteNumberCounter" ("year", "lastValue")
    VALUES (${year}, 1)
    ON CONFLICT ("year") DO UPDATE
    SET "lastValue" = "QuoteNumberCounter"."lastValue" + 1
    RETURNING "lastValue"
  `;
  const seq = rows[0]?.lastValue ?? 1;
  return formatNextQuoteNumber(prefix, seq - 1);
}

export async function nextQuoteNumber(
  tx?: Prisma.TransactionClient
): Promise<string> {
  const year = new Date().getFullYear();
  if (tx) {
    return allocateQuoteNumberFromCounter(tx, year);
  }
  return prisma.$transaction((inner) => allocateQuoteNumberFromCounter(inner, year));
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
