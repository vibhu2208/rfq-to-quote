import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { loadDashboardPageData } from "@/lib/dashboard/page-data";

export async function GET() {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const data = await loadDashboardPageData(scope);
  return NextResponse.json(data);
}