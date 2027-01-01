import type { Session } from "next-auth";
import { NextResponse } from "next/server";
import { canManageVendors, getAccessScope } from "@/lib/access/scope";
import { forbiddenJson } from "@/lib/access/guards";

export async function requireVendorsManage(session: Session | null) {
  const scope = await getAccessScope(session);
  if (!scope) {
    return {
      scope: null,
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!canManageVendors(scope)) {
    return { scope: null, error: forbiddenJson() };
  }
  return { scope, error: null };
}