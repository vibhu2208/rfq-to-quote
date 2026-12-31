import type { Prisma } from "@prisma/client";
import { andWhere } from "@/lib/access/where";
import { prisma } from "@/lib/prisma";
import {
  normalizeLeadEmailNorm,
  normalizeLeadPhoneNorm,
} from "@/lib/leads/contact-norm";

type DuplicateDb = typeof prisma | Prisma.TransactionClient;

function normalizeCompany(company: string) {
  return company.trim().toLowerCase().replace(/\s+/g, " ");
}

const duplicateSelect = {
  id: true,
  leadNumber: true,
  customerName: true,
  customerCompany: true,
  customerEmail: true,
  customerPhone: true,
  leadStage: true,
  createdAt: true,
} as const;

type DuplicateRow = {
  id: string;
  leadNumber: string;
  customerName: string;
  customerCompany: string;
  customerEmail: string;
  customerPhone: string;
  leadStage: string;
  createdAt: Date;
};

function sortDuplicatesOldestFirst(rows: DuplicateRow[], take: number) {
  return [...rows]
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .slice(0, take);
}

export async function findDuplicateLeads(input: {
  email?: string;
  phone?: string;
  company?: string;
  excludeId?: string;
  take?: number;
  client?: DuplicateDb;
  /** Restrict matches to leads the actor can see (`leadScopeWhere`). */
  scopeWhere?: Prisma.RfqWhereInput;
}) {
  const db = input.client ?? prisma;
  const emailNorm = normalizeLeadEmailNorm(input.email);
  const phoneNorm = normalizeLeadPhoneNorm(input.phone);
  const take = Math.min(input.take ?? 3, 10);
  const baseWhere = andWhere(
    {
      archivedAt: null,
      ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
    },
    input.scopeWhere
  );

  const indexed = await Promise.all([
    phoneNorm
      ? db.rfq.findMany({
          where: andWhere(baseWhere, { customerPhoneNorm: phoneNorm }),
          orderBy: { createdAt: "asc" },
          take,
          select: duplicateSelect,
        })
      : Promise.resolve([] as DuplicateRow[]),
    emailNorm
      ? db.rfq.findMany({
          where: andWhere(baseWhere, { customerEmailNorm: emailNorm }),
          orderBy: { createdAt: "asc" },
          take,
          select: duplicateSelect,
        })
      : Promise.resolve([] as DuplicateRow[]),
  ]);

  const byId = new Map<string, DuplicateRow>();
  for (const row of indexed.flat()) {
    byId.set(row.id, row);
  }

  if (!input.company?.trim()) {
    return sortDuplicatesOldestFirst([...byId.values()], take);
  }

  const companyNorm = normalizeCompany(input.company);
  const companyWhere: Prisma.RfqWhereInput = andWhere(
    andWhere(baseWhere, {
      customerCompany: { equals: companyNorm, mode: "insensitive" },
    }),
    byId.size ? { id: { notIn: [...byId.keys()] } } : undefined
  );
  const companyHits = await db.rfq.findMany({
    where: companyWhere,
    take,
    orderBy: { createdAt: "asc" },
    select: duplicateSelect,
  });
  for (const row of companyHits) byId.set(row.id, row);
  return sortDuplicatesOldestFirst([...byId.values()], take);
}