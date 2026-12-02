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

async function maxQuoteSuffixForPrefix(
  client: QuoteNumberClient,
  prefix: string
): Promise<number | null> {
  const pattern = `${prefix}%`;
  const rows = await client.$queryRaw<{ max_suffix: number | null }[]>`
    SELECT MAX(CAST(RIGHT("quoteNumber", 4) AS INTEGER)) AS max_suffix
    FROM "Quote"
    WHERE "quoteNumber" LIKE ${pattern}
  `;
  return rows[0]?.max_suffix ?? null;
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
