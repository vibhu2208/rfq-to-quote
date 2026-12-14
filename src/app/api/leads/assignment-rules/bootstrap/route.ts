import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { loadAssignmentRulesPageData } from "@/lib/leads/assignment-rules-page-data";

export async function GET() {
  const { error } = await requireSession();
  if (error) return error;

  const { rules, users } = await loadAssignmentRulesPageData();
  return NextResponse.json({ rules, users });
}