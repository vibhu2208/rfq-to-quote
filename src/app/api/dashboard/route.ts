import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { loadDashboardPageData } from "@/lib/dashboard/page-data";
import { serializeDashboardPageData } from "@/lib/dashboard/json";

export async function GET() {
  const { error } = await requireSession();
  if (error) return error;

  const data = await loadDashboardPageData();
  return NextResponse.json(serializeDashboardPageData(data));
}