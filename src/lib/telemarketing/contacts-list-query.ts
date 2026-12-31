import type { Prisma, TelemarketingCallStatus } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { andWhere } from "@/lib/access/where";
import {
  buildTelemarketingListWhere,
  mergeTelemarketingTextSearch,
  parseRemindersDueBefore,
} from "@/lib/telemarketing/list-query";

export const telemarketingContactListSelect = {
  id: true,
  name: true,
  company: true,
  role: true,
  phone: true,
  email: true,
  source: true,
  callStatus: true,
  tags: true,
  assignedToUserId: true,
  convertedLeadId: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  assignedTo: { select: { id: true, name: true, email: true } },
  _count: { select: { reminders: true, calls: true, alternatives: true } },
} satisfies Prisma.TelemarketingContactSelect;

export function telemarketingContactsListOrderBy(
  sort: "asc" | "desc",
  sortBy: "createdAt" | "company" | "name" | "callStatus"
): Prisma.TelemarketingContactOrderByWithRelationInput[] {
  return sortBy === "company"
    ? [{ company: sort }, { id: sort }]
    : sortBy === "name"
      ? [{ name: sort }, { id: sort }]
      : sortBy === "callStatus"
        ? [{ callStatus: sort }, { id: sort }]
        : [{ createdAt: sort }, { id: sort }];
}

export function parseTelemarketingContactsListParams(searchParams: URLSearchParams): {
  sort: "asc" | "desc";
  sortBy: "createdAt" | "company" | "name" | "callStatus";
  take: number;
  skip: number;
  status: TelemarketingCallStatus | "ALL" | null;
  remindersDueBefore: Date;
} {
  const sort: "asc" | "desc" = searchParams.get("sort") === "asc" ? "asc" : "desc";
  const sortByRaw = searchParams.get("sortBy") || "createdAt";
  const sortBy =
    sortByRaw === "company" || sortByRaw === "name" || sortByRaw === "callStatus"
      ? sortByRaw
      : "createdAt";
  const take = Math.min(Number(searchParams.get("take") || 50) || 50, 200);
  const skip = Math.max(Number(searchParams.get("skip") || 0) || 0, 0);
  const status = searchParams.get("status") as TelemarketingCallStatus | "ALL" | null;
  const remindersDueBefore = parseRemindersDueBefore(
    searchParams.get("remindersDueBefore"),
    new Date()
  );
  return { sort, sortBy, take, skip, status, remindersDueBefore };
}

/** Page total from tab-count groupBy — avoids a redundant count() when status groups run. */
export function telemarketingPageTotalFromStatusGroups(
  statusGroups: { callStatus: TelemarketingCallStatus; _count: { _all: number } }[],
  activeStatus: TelemarketingCallStatus | "ALL" | null | undefined
): number {
  if (activeStatus && activeStatus !== "ALL") {
    return (
      statusGroups.find((row) => row.callStatus === activeStatus)?._count._all ?? 0
    );
  }
  let total = 0;
  for (const row of statusGroups) {
    total += row._count._all;
  }
  return total;
}

export function telemarketingStatusCountsFromGroups(
  statusGroups: { callStatus: TelemarketingCallStatus; _count: { _all: number } }[]
): Record<string, number> {
  const statusCounts: Record<string, number> = { ALL: 0 };
  for (const row of statusGroups) {
    statusCounts[row.callStatus] = row._count._all;
    statusCounts.ALL += row._count._all;
  }
  return statusCounts;
}

export async function fetchTelemarketingContactsListGet(
  prisma: PrismaClient,
  searchParams: URLSearchParams,
  scopeWhere: Prisma.TelemarketingContactWhereInput = {}
): Promise<{
  items: Prisma.TelemarketingContactGetPayload<{
    select: typeof telemarketingContactListSelect & {
      reminders: {
        select: { id: true; type: true; dueAt: true; notes: true };
      };
    };
  }>[];
  total: number;
  statusCounts: Record<string, number>;
  dueReminders: Prisma.TelemarketingReminderGetPayload<{
    select: {
      id: true;
      type: true;
      dueAt: true;
      notes: true;
      status: true;
      contact: { select: { id: true; name: true; company: true; phone: true } };
      assignedTo: { select: { id: true; name: true } };
    };
  }>[];
  skip: number;
  take: number;
  hasMore: boolean;
}> {
  const { sort, sortBy, take, skip, status, remindersDueBefore } =
    parseTelemarketingContactsListParams(searchParams);

  let where = andWhere(buildTelemarketingListWhere(searchParams), scopeWhere);
  let countsWhere = andWhere(
    buildTelemarketingListWhere(searchParams, {
      omitCallStatus: true,
    }),
    scopeWhere
  );
  const q = searchParams.get("q")?.trim();
  if (q) {
    where = mergeTelemarketingTextSearch(where, q);
    countsWhere = mergeTelemarketingTextSearch(countsWhere, q);
  }

  const orderBy = telemarketingContactsListOrderBy(sort, sortBy);

  const [items, statusGroups, dueReminders] = await Promise.all([
    prisma.telemarketingContact.findMany({
      where,
      orderBy,
      take,
      skip,
      select: {
        ...telemarketingContactListSelect,
        reminders: {
          where: {
            status: "PENDING",
            dueAt: { lte: remindersDueBefore },
          },
          take: 3,
          orderBy: { dueAt: "asc" },
          select: { id: true, type: true, dueAt: true, notes: true },
        },
      },
    }),
    prisma.telemarketingContact.groupBy({
      by: ["callStatus"],
      where: countsWhere,
      _count: { _all: true },
    }),
    prisma.telemarketingReminder.findMany({
      where: {
        status: "PENDING",
        dueAt: { lte: new Date() },
        contact: andWhere({ archivedAt: null }, scopeWhere),
      },
      take: 20,
      orderBy: { dueAt: "asc" },
      select: {
        id: true,
        type: true,
        dueAt: true,
        notes: true,
        status: true,
        contact: {
          select: { id: true, name: true, company: true, phone: true },
        },
        assignedTo: { select: { id: true, name: true } },
      },
    }),
  ]);

  const statusCounts = telemarketingStatusCountsFromGroups(statusGroups);
  const total = telemarketingPageTotalFromStatusGroups(statusGroups, status);

  return {
    items,
    total,
    statusCounts,
    dueReminders,
    skip,
    take,
    hasMore: skip + items.length < total,
  };
}