import type { FollowUpStatus, FollowUpType } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { istDayBounds } from "@/lib/datetime/ist-day-bounds";
import { getCompanyConfig } from "@/lib/company";
import { sendGmailEmail } from "@/lib/gmail-smtp";
import { logLeadActivity } from "@/lib/leads/activity";
import { buildReminderCopy } from "@/lib/leads/reminder-copy";
import { prisma } from "@/lib/prisma";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { validateFutureDateTime } from "@/lib/datetime/future-datetime";
import { formatTelemarketingInstant } from "@/lib/telemarketing/datetime";

const OPEN_FOLLOW_UP = ["PENDING", "OVERDUE"] as const;

function followUpDueLabel(dueAt: Date) {
  return formatTelemarketingInstant(dueAt, { withTime: true });
}

function followUpScheduledTitle(type: string, dueAt: Date, title?: string) {
  const label = title?.trim() || type;
  return `${label} scheduled · due ${followUpDueLabel(dueAt)}`;
}

function followUpCompletedTitle(type: string, dueAt: Date, title?: string) {
  const label = title?.trim() || type;
  return `${label} completed · due ${followUpDueLabel(dueAt)}`;
}

export type FollowUpNotifyChannelResult = {
  sent: boolean;
  to?: string;
  messageId?: string;
  error?: string;
};

export type FollowUpNotifications = {
  email?: FollowUpNotifyChannelResult;
  whatsapp?: FollowUpNotifyChannelResult;
};

export type CreateFollowUpInput = {
  rfqId: string;
  type?: FollowUpType;
  dueAt: Date;
  title?: string;
  notes?: string;
  assignedToId?: string | null;
  createdById?: string | null;
  /** Channels to notify the client when the reminder is created. */
  notifyEmail?: boolean;
  notifyWhatsapp?: boolean;
  /** Optional edited outbound copy. Falls back to generated reminder copy. */
  emailSubject?: string;
  emailBody?: string;
  whatsappBody?: string;
};

export function normalizeFollowUpTitle(title?: string | null): string {
  return (title ?? "").trim().replace(/\s+/g, " ");
}

export type FollowUpScopeCountRow = {
  pending: number;
  today: number;
  overdue: number;
  all: number;
};

/** Maps a single aggregated COUNT(*) FILTER row to pill counts. */
export function followUpScopeCountsFromRow(row: {
  pending: bigint | number;
  today: bigint | number;
  overdue: bigint | number;
  all: bigint | number;
}): FollowUpScopeCountRow {
  return {
    pending: Number(row.pending),
    today: Number(row.today),
    overdue: Number(row.overdue),
    all: Number(row.all),
  };
}

/**
 * Dashboard lead KPIs — pending/overdue match /leads/follow-ups `scope=pending|overdue`.
 * `pending` is all open follow-ups (PENDING ∪ OVERDUE), so overdue is always a subset.
 */
/**
 * @param pendingPastDue Open rows still stored as PENDING with dueAt < now (subset of PENDING).
 *   Matches {@link refreshOverdueFollowUps} without writing status on dashboard load.
 */
export function dashboardFollowUpKpisFromStatusCounts(
  countsByStatus: Partial<Record<"PENDING" | "OVERDUE", number>>,
  pendingPastDue = 0
): Pick<FollowUpScopeCountRow, "pending" | "overdue"> {
  const overdueStored = countsByStatus.OVERDUE ?? 0;
  const pendingOnly = countsByStatus.PENDING ?? 0;
  return {
    pending: pendingOnly + overdueStored,
    overdue: overdueStored + pendingPastDue,
  };
}

/** Counts for /leads/follow-ups filter pills (open statuses refreshed by caller). */
export async function followUpScopeCounts(input?: {
  assignedToId?: string;
  /** When set, count only follow-ups on leads owned by this user. */
  ownerUserId?: string;
}): Promise<FollowUpScopeCountRow> {
  const now = new Date();
  const { startOfDayUtc, endOfDayUtc } = istDayBounds(now);
  const assigneeFilter = input?.assignedToId
    ? Prisma.sql`AND fu."assignedToId" = ${input.assignedToId}`
    : Prisma.empty;
  const ownerFilter = input?.ownerUserId
    ? Prisma.sql`AND rfq."assignedToUserId" = ${input.ownerUserId}`
    : Prisma.empty;

  const rows = await prisma.$queryRaw<
    Array<{
      pending: bigint;
      today: bigint;
      overdue: bigint;
      all: bigint;
    }>
  >`
    SELECT
      COUNT(*) FILTER (
        WHERE fu.status IN ('PENDING'::"FollowUpStatus", 'OVERDUE'::"FollowUpStatus")
      ) AS pending,
      COUNT(*) FILTER (
        WHERE fu.status IN ('PENDING'::"FollowUpStatus", 'OVERDUE'::"FollowUpStatus")
          AND fu."dueAt" >= ${startOfDayUtc}
          AND fu."dueAt" <= ${endOfDayUtc}
      ) AS today,
      COUNT(*) FILTER (
        WHERE fu.status = 'OVERDUE'::"FollowUpStatus"
          OR (
            fu.status = 'PENDING'::"FollowUpStatus"
            AND fu."dueAt" < ${now}
          )
      ) AS overdue,
      COUNT(*) AS all
    FROM "LeadFollowUp" AS fu
    INNER JOIN "Rfq" AS rfq ON rfq.id = fu."rfqId"
    WHERE 1 = 1
    ${assigneeFilter}
    ${ownerFilter}
  `;

  return followUpScopeCountsFromRow(
    rows[0] ?? {
      pending: BigInt(0),
      today: BigInt(0),
      overdue: BigInt(0),
      all: BigInt(0),
    }
  );
}

export async function findOpenFollowUpDuplicate(input: {
  rfqId: string;
  type: FollowUpType;
  dueAt: Date;
  title?: string | null;
}) {
  const normalizedTitle = normalizeFollowUpTitle(input.title);
  const candidates = await prisma.leadFollowUp.findMany({
    where: {
      rfqId: input.rfqId,
      type: input.type,
      dueAt: input.dueAt,
      status: { in: [...OPEN_FOLLOW_UP] },
    },
    orderBy: { createdAt: "asc" },
    take: 20,
  });
  return (
    candidates.find(
      (row) => normalizeFollowUpTitle(row.title) === normalizedTitle
    ) ?? null
  );
}

/** Persist follow-up row and CRM pointer — safe to await on the POST hot path. */
export async function createFollowUpRecord(input: CreateFollowUpInput) {
  const futureErr = validateFutureDateTime(input.dueAt);
  if (futureErr) {
    throw new Error(futureErr);
  }

  const followUp = await prisma.$transaction(async (tx) => {
    return tx.leadFollowUp.create({
      data: {
        rfqId: input.rfqId,
        type: input.type || "CALL",
        dueAt: input.dueAt,
        title: input.title || "",
        notes: input.notes || "",
        assignedToId: input.assignedToId || null,
        createdById: input.createdById || null,
        status: "PENDING",
      },
    });
  });
  await syncNextFollowUp(input.rfqId);
  return followUp;
}

export async function deliverFollowUpNotifications(
  input: CreateFollowUpInput & { followUpId: string }
): Promise<FollowUpNotifications> {
  const notifications: FollowUpNotifications = {};

  if (input.notifyEmail || input.notifyWhatsapp) {
    const rfq = await prisma.rfq.findUnique({
      where: { id: input.rfqId },
      select: {
        leadNumber: true,
        customerName: true,
        customerCompany: true,
        customerEmail: true,
        customerPhone: true,
      },
    });

    const company = getCompanyConfig();
    const generated = buildReminderCopy({
      customerName: rfq?.customerName || rfq?.customerCompany || "",
      leadNumber: rfq?.leadNumber || input.rfqId,
      dueAt: input.dueAt,
      title: input.title || "",
      notes: input.notes || "",
      companyName: company.name,
    });
    const emailSubject =
      (input.emailSubject || "").trim() || generated.subject;
    const emailBody = (input.emailBody || "").trim() || generated.text;
    const whatsappBody =
      (input.whatsappBody || "").trim() || generated.text;

    if (input.notifyEmail) {
      const to = (rfq?.customerEmail || "").trim();
      if (!to) {
        notifications.email = {
          sent: false,
          error: "No email address on this lead",
        };
      } else {
        try {
          const sent = await sendGmailEmail({
            to,
            subject: emailSubject,
            text: emailBody,
          });
          notifications.email = { sent: true, to, messageId: sent.messageId };

          await prisma.rfqMessage.create({
            data: {
              rfqId: input.rfqId,
              direction: "OUT",
              channel: "EMAIL",
              body: emailBody,
              meta: {
                kind: "reminder_notify",
                followUpId: input.followUpId,
                to,
                messageId: sent.messageId,
                subject: emailSubject,
              },
            },
          });

          await logLeadActivity({
            rfqId: input.rfqId,
            type: "EMAIL_SENT",
            title: `Reminder email sent to ${to}`,
            body: emailBody,
            actorId: input.createdById,
            meta: {
              kind: "reminder_notify",
              followUpId: input.followUpId,
              to,
              messageId: sent.messageId,
            },
          });
        } catch (err) {
          notifications.email = {
            sent: false,
            to,
            error: err instanceof Error ? err.message : "Could not send email",
          };
        }
      }
    }

    if (input.notifyWhatsapp) {
      const to = (rfq?.customerPhone || "").trim();
      if (!to) {
        notifications.whatsapp = {
          sent: false,
          error: "No phone number on this lead",
        };
      } else {
        try {
          const sent = await sendWhatsAppText({ to, body: whatsappBody });
          notifications.whatsapp = {
            sent: true,
            to: sent.to || to,
            messageId: sent.messageId,
          };

          await prisma.rfqMessage.create({
            data: {
              rfqId: input.rfqId,
              direction: "OUT",
              channel: "WHATSAPP",
              body: whatsappBody,
              meta: {
                kind: "reminder_notify",
                followUpId: input.followUpId,
                to: sent.to || to,
                messageId: sent.messageId,
              },
            },
          });

          await logLeadActivity({
            rfqId: input.rfqId,
            type: "WHATSAPP",
            title: `Reminder WhatsApp sent to ${sent.to || to}`,
            body: whatsappBody,
            actorId: input.createdById,
            meta: {
              kind: "reminder_notify",
              followUpId: input.followUpId,
              to: sent.to || to,
              messageId: sent.messageId,
            },
          });
        } catch (err) {
          notifications.whatsapp = {
            sent: false,
            to,
            error:
              err instanceof Error ? err.message : "Could not send WhatsApp",
          };
        }
      }
    }
  }

  return notifications;
}

export async function logFollowUpScheduled(input: CreateFollowUpInput & { followUpId: string }) {
  const notifyChannels = [
    ...(input.notifyEmail ? (["EMAIL"] as const) : []),
    ...(input.notifyWhatsapp ? (["WHATSAPP"] as const) : []),
  ];

  await logLeadActivity({
    rfqId: input.rfqId,
    type: "FOLLOW_UP_SCHEDULED",
    title: followUpScheduledTitle(
      input.type || "CALL",
      input.dueAt,
      input.title
    ),
    body: input.notes || "",
    actorId: input.createdById,
    meta: {
      followUpId: input.followUpId,
      dueAt: input.dueAt.toISOString(),
      notifyChannels,
    },
  });
}

/** Legacy entry — runs timeline + notifications on the request thread. */
export async function createFollowUp(input: CreateFollowUpInput) {
  const followUp = await createFollowUpRecord(input);
  await logFollowUpScheduled({ ...input, followUpId: followUp.id });
  const notifications = await deliverFollowUpNotifications({
    ...input,
    followUpId: followUp.id,
  });
  return { followUp, notifications };
}

export async function completeFollowUp(input: {
  id: string;
  actorId?: string | null;
  notes?: string;
}) {
  const existing = await prisma.leadFollowUp.findUniqueOrThrow({
    where: { id: input.id },
  });

  const followUp = await prisma.leadFollowUp.update({
    where: { id: input.id },
    data: {
      status: "DONE",
      completedAt: new Date(),
      notes: input.notes !== undefined ? input.notes : existing.notes,
    },
  });

  await syncNextFollowUp(existing.rfqId);

  void logLeadActivity({
    rfqId: existing.rfqId,
    type: "FOLLOW_UP_COMPLETED",
    title: followUpCompletedTitle(
      existing.type,
      existing.dueAt,
      existing.title
    ),
    body: input.notes || existing.notes || "",
    actorId: input.actorId,
    meta: { followUpId: followUp.id },
  }).catch(() => {});

  return followUp;
}

export function canRescheduleFollowUp(status: string) {
  return status === "PENDING" || status === "OVERDUE";
}

export class FollowUpClosedError extends Error {
  constructor() {
    super("This follow-up is already closed");
  }
}

async function syncNextFollowUp(rfqId: string) {
  await prisma.$transaction(async (tx) => {
    // Lock the next open row so a cancel cannot commit between the read and the pointer write.
    const locked = await tx.$queryRaw<Array<{ dueAt: Date }>>`
      SELECT "dueAt"
      FROM "LeadFollowUp"
      WHERE "rfqId" = ${rfqId}
        AND status IN ('PENDING'::"FollowUpStatus", 'OVERDUE'::"FollowUpStatus")
      ORDER BY "dueAt" ASC
      LIMIT 1
      FOR UPDATE
    `;
    await tx.rfq.update({
      where: { id: rfqId },
      data: { nextFollowUpAt: locked[0]?.dueAt ?? null },
    });
  });
}

export async function cancelFollowUp(input: {
  id: string;
  actorId?: string | null;
}) {
  const existing = await prisma.leadFollowUp.findUniqueOrThrow({
    where: { id: input.id },
  });
  const followUp = await prisma.leadFollowUp.update({
    where: { id: input.id },
    data: { status: "CANCELLED", completedAt: new Date() },
  });
  await syncNextFollowUp(existing.rfqId);
  await logLeadActivity({
    rfqId: existing.rfqId,
    type: "OTHER",
    title: existing.title ? `Cancelled: ${existing.title}` : "Follow-up cancelled",
    body: existing.notes || "",
    actorId: input.actorId,
    meta: { followUpId: followUp.id, action: "cancel" },
  });
  return followUp;
}

export async function rescheduleFollowUp(input: {
  id: string;
  dueAt: Date;
  actorId?: string | null;
}) {
  const existing = await prisma.leadFollowUp.findUniqueOrThrow({
    where: { id: input.id },
  });
  const updated = await prisma.leadFollowUp.updateMany({
    where: { id: input.id, status: { in: [...OPEN_FOLLOW_UP] } },
    data: { dueAt: input.dueAt, status: "PENDING", completedAt: null },
  });
  if (updated.count === 0) throw new FollowUpClosedError();
  const followUp = await prisma.leadFollowUp.findUniqueOrThrow({
    where: { id: input.id },
  });
  await syncNextFollowUp(existing.rfqId);
  await logLeadActivity({
    rfqId: existing.rfqId,
    type: "FOLLOW_UP_SCHEDULED",
    title: followUpScheduledTitle(
      existing.type,
      input.dueAt,
      existing.title ? `Rescheduled: ${existing.title}` : "Rescheduled"
    ),
    body: existing.notes || "",
    actorId: input.actorId,
    meta: {
      followUpId: followUp.id,
      action: "reschedule",
      dueAt: input.dueAt.toISOString(),
    },
  });
  return followUp;
}

const OVERDUE_REFRESH_MIN_INTERVAL_MS = 15_000;
let overdueRefreshPromise: Promise<void> | null = null;
let lastOverdueRefreshAt = 0;

export async function refreshOverdueFollowUps() {
  const now = new Date();
  await prisma.leadFollowUp.updateMany({
    where: { status: "PENDING", dueAt: { lt: now } },
    data: { status: "OVERDUE" },
  });
}

/**
 * Throttles overdue status writes on hot paths (follow-up scope tabs).
 * SSR / cron should pass `force: true` when freshness is required.
 */
export async function ensureOverdueFollowUpsFresh(opts?: {
  force?: boolean;
}): Promise<void> {
  const force = Boolean(opts?.force);
  const now = Date.now();
  if (!force && now - lastOverdueRefreshAt < OVERDUE_REFRESH_MIN_INTERVAL_MS) {
    return;
  }
  if (overdueRefreshPromise) {
    await overdueRefreshPromise;
    if (!force && Date.now() - lastOverdueRefreshAt < OVERDUE_REFRESH_MIN_INTERVAL_MS) {
      return;
    }
  }
  overdueRefreshPromise = refreshOverdueFollowUps()
    .then(() => {
      lastOverdueRefreshAt = Date.now();
    })
    .finally(() => {
      overdueRefreshPromise = null;
    });
  await overdueRefreshPromise;
}

/** @internal test helper */
export function resetOverdueFollowUpRefreshThrottleForTest() {
  overdueRefreshPromise = null;
  lastOverdueRefreshAt = 0;
}

export async function listFollowUps(input: {
  assignedToId?: string;
  /** When set, list only follow-ups on leads owned by this user. */
  ownerUserId?: string;
  status?: FollowUpStatus | FollowUpStatus[];
  dueBefore?: Date;
  dueAfter?: Date;
  take?: number;
}) {
  const statuses = input.status
    ? Array.isArray(input.status)
      ? input.status
      : [input.status]
    : undefined;

  return prisma.leadFollowUp.findMany({
    where: {
      ...(input.assignedToId ? { assignedToId: input.assignedToId } : {}),
      ...(input.ownerUserId
        ? { rfq: { is: { assignedToUserId: input.ownerUserId } } }
        : {}),
      ...(statuses ? { status: { in: statuses } } : {}),
      ...(input.dueBefore || input.dueAfter
        ? {
            dueAt: {
              ...(input.dueAfter ? { gte: input.dueAfter } : {}),
              ...(input.dueBefore ? { lte: input.dueBefore } : {}),
            },
          }
        : {}),
    },
    orderBy: { dueAt: "asc" },
    take: input.take ?? 100,
    select: {
      id: true,
      type: true,
      status: true,
      dueAt: true,
      title: true,
      notes: true,
      rfq: {
        select: {
          id: true,
          leadNumber: true,
          customerName: true,
          customerCompany: true,
          leadStage: true,
          priority: true,
        },
      },
      assignedTo: { select: { id: true, name: true, email: true } },
    },
  });
}
