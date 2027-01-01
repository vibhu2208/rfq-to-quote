import { prisma } from "@/lib/prisma";

const PRIMARY_SEARCH_LIMIT = 800;

/** Fast prefix search on indexed Party columns (organisation scoped). */
export async function findPartyPrimarySearchIds(
  organisationId: string,
  q: string,
  limit = PRIMARY_SEARCH_LIMIT
): Promise<string[]> {
  const trimmed = q.trim();
  if (!trimmed) return [];
  const prefix = `${trimmed.toLowerCase().replace(/[%_]/g, "")}%`;
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT p."id"
    FROM "Party" p
    WHERE p."organisationId" = ${organisationId}
      AND p."type" <> 'OTHER'::"PartyType"
      AND (
        lower(p."legalName") LIKE ${prefix}
        OR lower(coalesce(p."tradeName", '')) LIKE ${prefix}
        OR lower(coalesce(p."gstinLegalName", '')) LIKE ${prefix}
        OR lower(p."code") LIKE ${prefix}
        OR lower(coalesce(p."gstin", '')) LIKE ${prefix}
        OR lower(coalesce(p."sourceClientId", '')) LIKE ${prefix}
      )
    LIMIT ${limit}
  `;
  return rows.map((row) => row.id);
}