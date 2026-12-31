import type { Prisma } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import type { AccessScope } from "@/lib/access/scope";
import { partyScopeWhere } from "@/lib/access/where";

const NO_PARTY_MATCH: Prisma.PartyWhereInput = { id: "__none__" };

/**
 * When the actor can view all parties, returns null (no extra id filter).
 * Otherwise resolves scoped party ids once so list queries avoid OR + nested some() scans.
 */
export async function partyScopeIdWhere(
  prisma: PrismaClient,
  scope: AccessScope,
  organisationId: string
): Promise<Prisma.PartyWhereInput | null> {
  if (scope.canViewAllParties) return null;

  const scopeWhere = partyScopeWhere(scope);
  if (!scopeWhere || Object.keys(scopeWhere).length === 0) return null;

  const userId = scope.userId;
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT DISTINCT p."id"
    FROM "Party" p
    WHERE p."organisationId" = ${organisationId}
      AND (
        p."createdByUserId" = ${userId}
        OR EXISTS (
          SELECT 1 FROM "Rfq" r
          WHERE r."partyId" = p."id" AND r."assignedToUserId" = ${userId}
        )
        OR EXISTS (
          SELECT 1 FROM "ProformaInvoice" pi
          INNER JOIN "Quote" q ON q."id" = pi."quoteId"
          WHERE pi."partyId" = p."id" AND q."ownerUserId" = ${userId}
        )
        OR EXISTS (
          SELECT 1 FROM "Invoice" i
          INNER JOIN "ProformaInvoice" pi ON pi."id" = i."proformaInvoiceId"
          INNER JOIN "Quote" q ON q."id" = pi."quoteId"
          WHERE i."partyId" = p."id" AND q."ownerUserId" = ${userId}
        )
      )
  `;

  const ids = rows.map((row) => row.id);
  if (ids.length === 0) return NO_PARTY_MATCH;
  return { id: { in: ids } };
}

export function mergePartyScopeWhere(
  base: Prisma.PartyWhereInput,
  scopeFilter: Prisma.PartyWhereInput | null
): Prisma.PartyWhereInput {
  if (!scopeFilter) return base;
  return { AND: [base, scopeFilter] };
}