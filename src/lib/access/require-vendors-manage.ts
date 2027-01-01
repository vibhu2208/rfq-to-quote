import type { Session } from "next-auth";
import { NextResponse } from "next/server";
import { getAccessScope } from "@/lib/access/scope";
import { hasPermission, PERMISSIONS } from "@/lib/access/permissions";
import { forbiddenJson } from "@/lib/access/guards";

export async function requireVendorsManage(session: Session | null) {
  const scope = await getAccessScope(session);
  if (!scope) {
    return {
      scope: null,
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!hasPermission(scope.permissions, PERMISSIONS.VENDORS_MANAGE)) {
    return { scope: null, error: forbiddenJson() };
  }
  return { scope, error: null };
}