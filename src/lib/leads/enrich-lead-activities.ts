import type { LeadActivityType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  formatAssignmentUserLabel,
  formatLeadAssignmentActivityBody,
  isAssignmentReasonOnlyBody,
  leadAssignmentTransitionAlreadyInBody,
} from "@/lib/leads/assignment-activity";

type UserRow = { id: string; name: string | null; email: string | null };

type AssignmentMeta = {
  fromUserId?: string | null;
  toUserId?: string | null;
  fromUserName?: string | null;
  toUserName?: string | null;
};

function readAssignmentMeta(meta: unknown): AssignmentMeta {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return {};
  const m = meta as Record<string, unknown>;
  return {
    fromUserId: typeof m.fromUserId === "string" ? m.fromUserId : null,
    toUserId: typeof m.toUserId === "string" ? m.toUserId : null,
    fromUserName: typeof m.fromUserName === "string" ? m.fromUserName : null,
    toUserName: typeof m.toUserName === "string" ? m.toUserName : null,
  };
}

function userFromMetaNames(meta: AssignmentMeta, which: "from" | "to"): UserRow | null {
  const name = which === "from" ? meta.fromUserName : meta.toUserName;
  if (!name?.trim()) return null;
  return { id: "", name: name.trim(), email: null };
}

export function resolveAssignmentActivityBody(input: {
  body: string;
  meta: unknown;
  userById: Record<string, UserRow>;
}): string {
  const trimmed = (input.body ?? "").trim();
  if (leadAssignmentTransitionAlreadyInBody(trimmed)) {
    return trimmed;
  }

  const meta = readAssignmentMeta(input.meta);
  const fromUser =
    (meta.fromUserId ? input.userById[meta.fromUserId] : null) ??
    userFromMetaNames(meta, "from");
  const toUser =
    (meta.toUserId ? input.userById[meta.toUserId] : null) ??
    userFromMetaNames(meta, "to");

  if (!fromUser && !toUser && meta.fromUserId == null && meta.toUserId == null) {
    return trimmed;
  }

  const reason = isAssignmentReasonOnlyBody(trimmed) ? trimmed : "";
  return formatLeadAssignmentActivityBody({ fromUser, toUser, reason });
}

export type LeadActivityRow = {
  id: string;
  type: LeadActivityType;
  title: string;
  body: string;
  meta?: Prisma.JsonValue | null;
  createdAt: Date;
  actor?: UserRow | null;
};

/** Resolve assignment owner names at read time (legacy rows stored only the reason in body). */
export async function enrichLeadActivitiesForDisplay<
  T extends LeadActivityRow,
>(activities: T[]): Promise<T[]> {
  const needsEnrich = activities.filter(
    (a) =>
      a.type === "ASSIGNMENT_CHANGED" &&
      !leadAssignmentTransitionAlreadyInBody((a.body ?? "").trim())
  );
  if (!needsEnrich.length) return activities;

  const userIds = new Set<string>();
  for (const row of needsEnrich) {
    const meta = readAssignmentMeta(row.meta);
    if (meta.fromUserId) userIds.add(meta.fromUserId);
    if (meta.toUserId) userIds.add(meta.toUserId);
  }

  const userRows = userIds.size
    ? await prisma.user.findMany({
        where: { id: { in: [...userIds] } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const userById = Object.fromEntries(userRows.map((u) => [u.id, u]));

  return activities.map((row) => {
    if (row.type !== "ASSIGNMENT_CHANGED") return row;
    const body = resolveAssignmentActivityBody({
      body: row.body ?? "",
      meta: row.meta,
      userById,
    });
    if (body === (row.body ?? "").trim()) return row;
    return { ...row, body };
  });
}

export { formatAssignmentUserLabel };