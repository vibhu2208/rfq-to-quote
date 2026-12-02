import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type LeadNumberClient = Prisma.TransactionClient | typeof prisma;

export function formatLeadNumber(prefix: string, maxSuffix: number | null | undefined): string {
  const seq = (maxSuffix ?? 0) + 1;
  return `${prefix}${String(seq).padStart(5, "0")}`;
}

export function leadNumberYearUpperBound(prefix: string): string {
  const match = /^L-(\d{4})-$/.exec(prefix);
  if (!match) return `${prefix}\uffff`;
  const year = Number(match[1]);
  return `L-${year + 1}-`;
}

export function leadNumberSuffix(leadNumber: string): number | null {
  const match = /(\d{5})$/.exec(leadNumber.trim());
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) ? n : null;
}

/** Index-friendly: range on leadNumber, no MAX scan over CAST(RIGHT(...)). */
async function maxLeadSuffixForPrefix(
  client: LeadNumberClient,
  prefix: string
): Promise<number | null> {
  const upper = leadNumberYearUpperBound(prefix);
  const rows = await client.$queryRaw<{ leadNumber: string }[]>`
    SELECT "leadNumber"
    FROM "Rfq"
    WHERE "leadNumber" >= ${prefix} AND "leadNumber" < ${upper}
    ORDER BY "leadNumber" DESC
    LIMIT 1
  `;
  if (!rows[0]?.leadNumber) return null;
  return leadNumberSuffix(rows[0].leadNumber);
}

export async function nextLeadNumber(
  client: LeadNumberClient = prisma,
  now = new Date()
): Promise<string> {
  const year = now.getFullYear();
  const prefix = `L-${year}-`;
  const maxSuffix = await maxLeadSuffixForPrefix(client, prefix);
  return formatLeadNumber(prefix, maxSuffix);
}