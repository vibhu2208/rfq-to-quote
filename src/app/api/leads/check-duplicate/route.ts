import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { leadScopeWhere } from "@/lib/access/where";
import { findDuplicateLeads } from "@/lib/leads/duplicates";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const phone = searchParams.get("phone")?.trim() || "";
  const email = searchParams.get("email")?.trim() || "";
  const company = searchParams.get("company")?.trim() || "";

  if (!phone && !email && !company) {
    return NextResponse.json({ duplicates: [] });
  }

  const dupes = await findDuplicateLeads({
    phone: phone || undefined,
    email: email || undefined,
    company: company || undefined,
    take: 3,
    scopeWhere: leadScopeWhere(scope),
  });

  return NextResponse.json({
    duplicates: dupes.map((row) => ({
      id: row.id,
      leadNumber: row.leadNumber,
      customerName: row.customerName,
    })),
  });
}
