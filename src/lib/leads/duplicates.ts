import { prisma } from "@/lib/prisma";
import {
  normalizeLeadEmailNorm,
  normalizeLeadPhoneNorm,
} from "@/lib/leads/contact-norm";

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

export async function findDuplicateLeads(input: {
  email?: string;
  phone?: string;
  company?: string;
  excludeId?: string;
  take?: number;
}) {
  const emailNorm = normalizeLeadEmailNorm(input.email);
  const phoneNorm = normalizeLeadPhoneNorm(input.phone);
  const take = input.take ?? 10;
  const baseWhere = {
    archivedAt: null,
    ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
  };

  const indexed =
    emailNorm || phoneNorm
      ? await Promise.all([
          phoneNorm
            ? prisma.rfq.findFirst({
                where: { ...baseWhere, customerPhoneNorm: phoneNorm },
                orderBy: { createdAt: "desc" },
                select: duplicateSelect,
              })
            : Promise.resolve(null),
          emailNorm
            ? prisma.rfq.findFirst({
                where: { ...baseWhere, customerEmailNorm: emailNorm },
                orderBy: { createdAt: "desc" },
                select: duplicateSelect,
              })
            : Promise.resolve(null),
        ])
      : [null, null];

  const byId = new Map<string, (typeof indexed)[number] & object>();
  for (const row of indexed) {
    if (row) byId.set(row.id, row);
  }

  if (!input.company?.trim()) {
    return [...byId.values()].slice(0, take);
  }

  const companyNorm = normalizeCompany(input.company);
  const companyHits = await prisma.rfq.findMany({
    where: {
      ...baseWhere,
      customerCompany: { equals: companyNorm, mode: "insensitive" },
      ...(byId.size ? { id: { notIn: [...byId.keys()] } } : {}),
    },
    take: Math.max(0, take - byId.size),
    orderBy: { createdAt: "desc" },
    select: duplicateSelect,
  });
  for (const row of companyHits) byId.set(row.id, row);
  return [...byId.values()].slice(0, take);
}
