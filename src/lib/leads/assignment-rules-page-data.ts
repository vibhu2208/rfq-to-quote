import { prisma } from "@/lib/prisma";

export type AssignmentRuleListItem = {
  id: string;
  name: string;
  type: string;
  active: boolean;
  priority: number;
  config: {
    userIds?: string[];
    categoryKeywords?: string[];
    states?: string[];
  };
};

export type AssignmentRulesPageUser = {
  id: string;
  name: string | null;
  email: string;
};

export async function loadAssignmentRulesPageData(
  organisationId?: string | null
): Promise<{
  rules: AssignmentRuleListItem[];
  users: AssignmentRulesPageUser[];
}> {
  const [rules, users] = await Promise.all([
    prisma.leadAssignmentRule.findMany({
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        type: true,
        active: true,
        priority: true,
        config: true,
      },
    }),
    prisma.user.findMany({
      where: organisationId
        ? {
            memberships: {
              some: { organisationId, status: "ACTIVE" },
            },
          }
        : { id: "__none__" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    }),
  ]);

  return {
    rules: rules.map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      active: r.active,
      priority: r.priority,
      config: (r.config ?? {}) as AssignmentRuleListItem["config"],
    })),
    users,
  };
}