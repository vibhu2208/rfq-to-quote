import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getAccessScope, type AccessScope } from "@/lib/access/scope";
import type { Session } from "next-auth";

export async function requireAccessScope(): Promise<
  | { session: Session; scope: AccessScope; error: null }
  | { session: null; scope: null; error: NextResponse }
> {
  const { session, error } = await requireSession();
  if (error || !session) {
    return {
      session: null,
      scope: null,
      error:
        error ??
        NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  const scope = await getAccessScope(session);
  if (!scope) {
    return {
      session: null,
      scope: null,
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  return { session, scope, error: null };
}
