import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getAdminTaxonomy } from "@/lib/admin-taxonomy";
import { requireVendorsManage } from "@/lib/access/require-vendors-manage";

export async function GET() {
  const { session, error } = await requireSession();
  if (error) return error;
  const gate = await requireVendorsManage(session);
  if (gate.error) return gate.error;

  const categories = await getAdminTaxonomy();
  return NextResponse.json({ categories });
}
