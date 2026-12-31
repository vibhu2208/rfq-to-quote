import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { bumpAccessVersion } from "@/lib/access/claims";
import { assignLead } from "@/lib/leads/assignment";
import { OPEN_STAGES } from "@/lib/leads/constants";

export const CRM_ROLE_CODES = ["OWNER", "MANAGER", "SALES_REP"] as const;
export type CrmRoleCode = (typeof CRM_ROLE_CODES)[number];

export function isCrmRoleCode(value: string): value is CrmRoleCode {
  return (CRM_ROLE_CODES as readonly string[]).includes(value);
}

export async function listOrgUsers(organisationId: string) {
  const memberships = await prisma.organisationMembership.findMany({
    where: { organisationId },
    include: {
      user: { select: { id: true, name: true, email: true, createdAt: true } },
      roles: { include: { role: { select: { code: true, name: true } } } },
    },
    orderBy: { createdAt: "asc" },
  });
  return memberships.map((row) => ({
    id: row.user.id,
    name: row.user.name,
    email: row.user.email,
    status: row.status,
    roles: row.roles.map((r) => r.role.code),
    createdAt: row.user.createdAt.toISOString(),
  }));
}

export async function createOrgUser(input: {
  organisationId: string;
  name: string;
  email: string;
  password: string;
  roleCode: CrmRoleCode;
}) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    throw Object.assign(new Error("A user with that email already exists"), {
      status: 409,
    });
  }

  const role = await prisma.role.findUnique({
    where: {
      organisationId_code: {
        organisationId: input.organisationId,
        code: input.roleCode,
      },
    },
    select: { id: true },
  });
  if (!role) {
    throw Object.assign(new Error("Role is not seeded for this organisation"), {
      status: 400,
    });
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name: input.name.trim(),
        email,
        passwordHash,
      },
      select: { id: true, name: true, email: true },
    });
    const membership = await tx.organisationMembership.create({
      data: {
        organisationId: input.organisationId,
        userId: created.id,
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });
    await tx.membershipRole.create({
      data: { membershipId: membership.id, roleId: role.id },
    });
    return created;
  });

  return user;
}

async function membershipFor(organisationId: string, userId: string) {
  return prisma.organisationMembership.findUnique({
    where: { organisationId_userId: { organisationId, userId } },
    include: {
      roles: { include: { role: { select: { id: true, code: true } } } },
    },
  });
}

async function ownerCount(organisationId: string) {
  return prisma.organisationMembership.count({
    where: {
      organisationId,
      status: "ACTIVE",
      roles: { some: { role: { code: "OWNER" } } },
    },
  });
}

export async function setOrgUserRole(input: {
  organisationId: string;
  userId: string;
  roleCode: CrmRoleCode;
}) {
  const membership = await membershipFor(input.organisationId, input.userId);
  if (!membership) {
    throw Object.assign(new Error("Not found"), { status: 404 });
  }
  const currentCrm = membership.roles
    .map((r) => r.role.code)
    .filter(isCrmRoleCode);
  if (currentCrm.includes("OWNER") && input.roleCode !== "OWNER") {
    if ((await ownerCount(input.organisationId)) <= 1) {
      throw Object.assign(new Error("The last owner cannot be demoted"), {
        status: 400,
      });
    }
  }

  const role = await prisma.role.findUnique({
    where: {
      organisationId_code: {
        organisationId: input.organisationId,
        code: input.roleCode,
      },
    },
    select: { id: true },
  });
  if (!role) {
    throw Object.assign(new Error("Role is not seeded for this organisation"), {
      status: 400,
    });
  }

  const crmRoleIds = membership.roles
    .filter((r) => isCrmRoleCode(r.role.code))
    .map((r) => r.role.id);

  await prisma.$transaction(async (tx) => {
    if (crmRoleIds.length > 0) {
      await tx.membershipRole.deleteMany({
        where: { membershipId: membership.id, roleId: { in: crmRoleIds } },
      });
    }
    await tx.membershipRole.create({
      data: { membershipId: membership.id, roleId: role.id },
    });
  });
  await bumpAccessVersion(input.userId);
}

export async function suspendOrgUser(input: {
  organisationId: string;
  userId: string;
  actorId: string;
}) {
  if (input.userId === input.actorId) {
    throw Object.assign(new Error("You cannot suspend your own account"), {
      status: 400,
    });
  }
  const membership = await membershipFor(input.organisationId, input.userId);
  if (!membership) {
    throw Object.assign(new Error("Not found"), { status: 404 });
  }
  const isOwner = membership.roles.some((r) => r.role.code === "OWNER");
  if (isOwner && (await ownerCount(input.organisationId)) <= 1) {
    throw Object.assign(new Error("The last owner cannot be suspended"), {
      status: 400,
    });
  }

  await prisma.organisationMembership.update({
    where: { id: membership.id },
    data: { status: "SUSPENDED" },
  });
  await bumpAccessVersion(input.userId);

  const openLeads = await prisma.rfq.findMany({
    where: {
      assignedToUserId: input.userId,
      archivedAt: null,
      leadStage: { in: OPEN_STAGES },
    },
    select: { id: true },
  });
  for (const lead of openLeads) {
    await assignLead({
      rfqId: lead.id,
      toUserId: null,
      actorId: input.actorId,
      reason: "Owner deactivated",
    });
  }
}

export async function reactivateOrgUser(input: {
  organisationId: string;
  userId: string;
}) {
  const membership = await membershipFor(input.organisationId, input.userId);
  if (!membership) {
    throw Object.assign(new Error("Not found"), { status: 404 });
  }
  await prisma.organisationMembership.update({
    where: { id: membership.id },
    data: { status: "ACTIVE", joinedAt: membership.joinedAt ?? new Date() },
  });
  await bumpAccessVersion(input.userId);
}
