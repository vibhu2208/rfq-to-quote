import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { forbiddenJson } from "@/lib/access/guards";
import { loadAssignmentRulesPageData } from "@/lib/leads/assignment-rules-page-data";

export async function GET() {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!scope.canManageAssignmentRules) return forbiddenJson();

  const { rules, users } = await loadAssignmentRulesPageData(scope.organisationId);
  return NextResponse.json({ rules, users });
}
