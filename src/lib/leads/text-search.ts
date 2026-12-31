import type { Prisma } from "@prisma/client";
import {
  normalizeLeadEmailNorm,
  normalizeLeadPhoneNorm,
} from "@/lib/leads/contact-norm";
import { prismaIlikeContains, prismaIlikeStartsWith } from "@/lib/prisma-like";

/** Text search clause for leads list/KPI filters — prefers indexed norm columns when possible. */
export function buildLeadTextSearchWhere(q: string): Prisma.RfqWhereInput | null {
  const trimmed = q.trim();
  if (!trimmed) return null;

  const or: Prisma.RfqWhereInput[] = [];

  or.push({ leadNumber: prismaIlikeStartsWith(trimmed) });

  const emailNorm = normalizeLeadEmailNorm(trimmed);
  if (emailNorm.includes("@")) {
    or.push({ customerEmailNorm: emailNorm });
    if (trimmed.includes("@")) {
      or.push({ customerEmail: prismaIlikeContains(trimmed) });
    }
  }

  const phoneNorm = normalizeLeadPhoneNorm(trimmed);
  if (phoneNorm.length >= 7) {
    or.push({ customerPhoneNorm: phoneNorm });
  }

  if (trimmed.length >= 2) {
    or.push(
      { customerPhone: prismaIlikeContains(trimmed) },
      { customerName: prismaIlikeContains(trimmed) },
      { customerCompany: prismaIlikeContains(trimmed) }
    );
  }

  if (trimmed.length >= 3) {
    or.push(
      { subject: prismaIlikeContains(trimmed) },
      { category: prismaIlikeContains(trimmed) },
      { parsedCategory: prismaIlikeContains(trimmed) }
    );
  }

  return { OR: or };
}