import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api";
import { getAccessScope } from "@/lib/access/scope";
import { canListOrgUsersForAssignment } from "@/lib/access/assignable-directory";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { session, error } = await requireSession();
  if (error) return error;
  const scope = await getAccessScope(session);
  if (!scope) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canListOrgUsersForAssignment(scope)) {
    const self = await prisma.user.findUnique({
      where: { id: scope.userId },
      select: { id: true, name: true, email: true },
    });
    return NextResponse.json({
      items: self ? [{ id: self.id, name: self.name, email: self.email }] : [],
    });
  }

  const users = await prisma.user.findMany({
    where: scope.organisationId
      ? {
          memberships: {
            some: {
              organisationId: scope.organisationId,
              status: "ACTIVE",
            },
          },
        }
      : { id: "__none__" },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true },
  });

  return NextResponse.json({ items: users });
}