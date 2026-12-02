import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type LeadNumberClient = Prisma.TransactionClient | typeof prisma;

export function formatLeadNumber(prefix: string, maxSuffix: number | null | undefined): string {
  const seq = (maxSuffix ?? 0) + 1;
  return `${prefix}${String(seq).padStart(5, "0")}`;
}

async function maxLeadSuffixForPrefix(
  client: LeadNumberClient,
  prefix: string
): Promise<number | null> {
  const pattern = `${prefix}%`;
  const rows = await client.$queryRaw<{ max_suffix: number | null }[]>`
    SELECT MAX(CAST(RIGHT("leadNumber", 5) AS INTEGER)) AS max_suffix
    FROM "Rfq"
    WHERE "leadNumber" LIKE ${pattern}
  `;
  return rows[0]?.max_suffix ?? null;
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
