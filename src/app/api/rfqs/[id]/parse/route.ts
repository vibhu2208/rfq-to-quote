import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { findLeadForScope, notFoundJson } from "@/lib/access/guards";
import { parseAndUpdateRfq } from "@/lib/rfq";
import { invalidateWorkspaceMatchCache } from "@/lib/rfq-workspace-match-cache";
import { userFacingParseError } from "@/lib/fetch-error";

type Params = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(_req: NextRequest, { params }: Params) {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!(await findLeadForScope(id, scope))) return notFoundJson();
  try {
    const rfq = await parseAndUpdateRfq(id);
    invalidateWorkspaceMatchCache(id);
    return NextResponse.json(rfq);
  } catch (e) {
    const message = userFacingParseError(e instanceof Error ? e.message : "Parse failed");
    return NextResponse.json({ error: message || "Parse failed" }, { status: 500 });
  }
}
