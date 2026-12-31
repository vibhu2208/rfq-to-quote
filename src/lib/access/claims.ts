import { prisma } from "@/lib/prisma";
import { ALL_CRM_PERMISSIONS } from "@/lib/access/permissions";

export type AccessClaims = {
  organisationId: string;
  roleCodes: string[];
  permissions: string[];
  accessVersion: number;
};

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

/** Load role and permission claims from the database. Call at login or JWT refresh only. */
export async function loadAccessClaims(userId: string): Promise<AccessClaims | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { accessVersion: true },
  });
  if (!user) return null;

  const membership = await prisma.organisationMembership.findFirst({
    where: { userId, status: "ACTIVE" },
    include: {
      roles: {
        include: {
          role: {
            include: {
              permissions: { include: { permission: true } },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  if (!membership) {
    return {
      organisationId: "",
      roleCodes: [],
      permissions: [],
      accessVersion: user.accessVersion,
    };
  }

  const roleCodes = unique(membership.roles.map((row) => row.role.code));
  const allowed = new Set<string>();
  const denied = new Set<string>();

  for (const membershipRole of membership.roles) {
    const code = membershipRole.role.code;
    if (code === "ADMIN" || code === "OWNER") {
      for (const perm of ALL_CRM_PERMISSIONS) allowed.add(perm);
    }
    for (const rp of membershipRole.role.permissions) {
      if (rp.effect === "DENY") denied.add(rp.permission.code);
      if (rp.effect === "ALLOW") allowed.add(rp.permission.code);
    }
  }

  for (const code of denied) allowed.delete(code);

  return {
    organisationId: membership.organisationId,
    roleCodes,
    permissions: [...allowed],
    accessVersion: user.accessVersion,
  };
}

export async function bumpAccessVersion(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { accessVersion: { increment: 1 } },
  });
}
