import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { leadScopeWhere } from "@/lib/access/where";
import { parseLeadFiltersFromSearchParams } from "@/lib/leads/filters";
import { computeLeadKpis, markBreachedSlas } from "@/lib/leads/kpis";

export async function GET(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const filters = parseLeadFiltersFromSearchParams(
    searchParams,
    session?.user?.id
  );
  if (!scope.canViewAllLeads) {
    filters.assignedToUserId = "me";
    filters.mineUserId = scope.userId;
  }

  if (searchParams.get("escalate") === "1") {
    await markBreachedSlas();
  }

  const kpis = await computeLeadKpis(filters, {
    scopeWhere: leadScopeWhere(scope),
  });
  return NextResponse.json(kpis);
}
