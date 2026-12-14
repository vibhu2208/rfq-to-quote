import { prisma } from "@/lib/prisma";

/** One groupBy for declined outreach counts on a page of vendors (avoids per-row _count). */
export async function declinedOutreachCountsByVendorId(
  vendorIds: string[]
): Promise<Map<string, number>> {
  if (vendorIds.length === 0) return new Map();

  const rows = await prisma.vendorOutreach.groupBy({
    by: ["vendorId"],
    where: { vendorId: { in: vendorIds }, status: "DECLINED" },
    _count: { _all: true },
  });

  return new Map(rows.map((row) => [row.vendorId, row._count._all]));
}