import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { findDuplicateLeads } from "@/lib/leads/duplicates";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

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
  });

  return NextResponse.json({
    duplicates: dupes.map((row) => ({
      id: row.id,
      leadNumber: row.leadNumber,
      customerName: row.customerName,
    })),
  });
}