import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/** Bump parent quote `updatedAt` after child line writes that skip the Quote row. */
export async function touchQuoteUpdatedAt(quoteId: string) {
  await prisma.quote.update({
    where: { id: quoteId },
    data: { updatedAt: new Date() },
  });
}

export type QuoteSqlTx = {
  $executeRaw: (
    query: Prisma.Sql | TemplateStringsArray,
    ...values: unknown[]
  ) => Promise<unknown>;
};

export async function touchQuoteUpdatedAtSql(tx: QuoteSqlTx, quoteId: string) {
  await tx.$executeRaw`
    UPDATE "Quote" SET "updatedAt" = NOW() WHERE id = ${quoteId}
  `;
}