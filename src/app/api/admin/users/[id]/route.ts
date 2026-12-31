import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAccessScope } from "@/lib/access/session";
import { forbiddenJson, notFoundJson } from "@/lib/access/guards";
import {
  isCrmRoleCode,
  reactivateOrgUser,
  setOrgUserRole,
  suspendOrgUser,
} from "@/lib/access/users";

const patchSchema = z.object({
  roleCode: z.string().optional(),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
});

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  const { scope, error } = await requireAccessScope();
  if (error) return error;
  if (!scope.canManageUsers) return forbiddenJson("Users management is owner-only");
  if (!scope.organisationId) {
    return NextResponse.json({ error: "Organisation missing" }, { status: 400 });
  }

  const { id } = await params;
  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    if (parsed.data.roleCode) {
      if (!isCrmRoleCode(parsed.data.roleCode)) {
        return NextResponse.json({ error: "Invalid role" }, { status: 400 });
      }
      await setOrgUserRole({
        organisationId: scope.organisationId,
        userId: id,
        roleCode: parsed.data.roleCode,
      });
    }
    if (parsed.data.status === "SUSPENDED") {
      await suspendOrgUser({
        organisationId: scope.organisationId,
        userId: id,
        actorId: scope.userId,
      });
    } else if (parsed.data.status === "ACTIVE") {
      await reactivateOrgUser({
        organisationId: scope.organisationId,
        userId: id,
      });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    const status = (err as { status?: number }).status || 500;
    if (status === 404) return notFoundJson();
    const message = err instanceof Error ? err.message : "Failed to update user";
    return NextResponse.json({ error: message }, { status });
  }
}
