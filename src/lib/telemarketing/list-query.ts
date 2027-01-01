import type { Prisma, TelemarketingCallStatus } from "@prisma/client";

export type BuildTelemarketingListWhereOptions = {
  /** Status tab counts should ignore the active status filter. */
  omitCallStatus?: boolean;
};

const MAX_REMINDERS_LOOKAHEAD_MS = 2 * 24 * 60 * 60 * 1000;

/** Client sends its local end-of-day; the server clock (UTC) can't know the user's "today". */
export function parseRemindersDueBefore(raw: string | null, now: Date): Date {
  if (!raw) return now;
  const parsed = new Date(raw);
  const ms = parsed.getTime();
  if (!Number.isFinite(ms) || ms - now.getTime() > MAX_REMINDERS_LOOKAHEAD_MS) return now;
  return parsed;
}

export function buildTelemarketingListWhere(
  params: URLSearchParams,
  options: BuildTelemarketingListWhereOptions = {}
): Prisma.TelemarketingContactWhereInput {
  const status = params.get("status") as TelemarketingCallStatus | "ALL" | null;
  const source = params.get("source");
  const view = params.get("view") || "active";
  const assignee = params.get("assignee");
  const tag = params.get("tag")?.trim();
  const district = params.get("district")?.trim();
  const primaryContactId = params.get("primaryContactId");

  if (primaryContactId) {
    return { primaryContactId, archivedAt: null };
  }

  const where: Prisma.TelemarketingContactWhereInput = {
    primaryContactId: null,
  };

  if (view === "archived") {
    where.archivedAt = { not: null };
  } else {
    where.archivedAt = null;
  }

  if (source === "MANUAL" || source === "IMPORTED") {
    where.source = source;
  }

  if (!options.omitCallStatus && status && status !== "ALL") {
    where.callStatus = status;
  }

  if (assignee === "unassigned") {
    where.assignedToUserId = null;
  } else if (assignee) {
    where.assignedToUserId = assignee;
  }

  if (district) {
    where.tags = { array_contains: district };
  } else if (tag) {
    where.tags = { array_contains: tag };
  }

  return where;
}

function telemarketingTextSearchOr(
  q: string
): Prisma.TelemarketingContactWhereInput[] {
  const mode = "insensitive" as const;
  return [
    { name: { contains: q, mode } },
    { company: { contains: q, mode } },
    { phone: { contains: q, mode } },
    { email: { contains: q, mode } },
    { role: { contains: q, mode } },
  ];
}

/** Applies list-scoped substring search in the same query as filters (no id pre-scan). */
export function mergeTelemarketingTextSearch(
  where: Prisma.TelemarketingContactWhereInput,
  q: string
): Prisma.TelemarketingContactWhereInput {
  const trimmed = q.trim();
  if (!trimmed) return where;

  const andPrev = where.AND
    ? Array.isArray(where.AND)
      ? where.AND
      : [where.AND]
    : [];

  return {
    ...where,
    AND: [...andPrev, { OR: telemarketingTextSearchOr(trimmed) }],
  };
}

/** @deprecated Use `mergeTelemarketingTextSearch` — kept for call-site compatibility. */
export function applyTelemarketingTextSearch(
  where: Prisma.TelemarketingContactWhereInput,
  q: string
): Prisma.TelemarketingContactWhereInput {
  return mergeTelemarketingTextSearch(where, q);
}