import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAccessScope } from "@/lib/access/session";
import { forbiddenJson } from "@/lib/access/guards";
import {
  createOrgUser,
  isCrmRoleCode,
  listOrgUsers,
} from "@/lib/access/users";

const createSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().email(),
  password: z.string().min(8),
  roleCode: z.string(),
});

export async function GET() {
  const { scope, error } = await requireAccessScope();
  if (error) return error;
  if (!scope.canManageUsers) return forbiddenJson("Users management is owner-only");
  if (!scope.organisationId) {
    return NextResponse.json({ error: "Organisation missing" }, { status: 400 });
  }
  const items = await listOrgUsers(scope.organisationId);
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const { scope, error } = await requireAccessScope();
  if (error) return error;
  if (!scope.canManageUsers) return forbiddenJson("Users management is owner-only");
  if (!scope.organisationId) {
    return NextResponse.json({ error: "Organisation missing" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  if (!isCrmRoleCode(parsed.data.roleCode)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }

  try {
    const user = await createOrgUser({
      organisationId: scope.organisationId,
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
      roleCode: parsed.data.roleCode,
    });
    return NextResponse.json(user, { status: 201 });
  } catch (err) {
    const status = (err as { status?: number }).status || 500;
    const message = err instanceof Error ? err.message : "Failed to create user";
    return NextResponse.json({ error: message }, { status });
  }
}
