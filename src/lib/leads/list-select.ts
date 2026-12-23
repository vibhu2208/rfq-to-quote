import type { Prisma } from "@prisma/client";

const LEAD_LIST_OPEN_FOLLOW_UP_STATUSES = ["PENDING", "OVERDUE"] as const;

/** Slim list projection — table cells only, no parse/marketplace blobs. */
export const leadListSelect = {
  id: true,
  leadNumber: true,
  channel: true,
  subject: true,
  rawText: true,
  customerName: true,
  customerCompany: true,
  customerEmail: true,
  customerPhone: true,
  category: true,
  parsedCategory: true,
  parseConfidence: true,
  leadStage: true,
  priority: true,
  intakeKind: true,
  junkReason: true,
  stageDetail: true,
  expectedValue: true,
  expectedClosureAt: true,
  nextFollowUpAt: true,
  slaDueAt: true,
  slaBreachedAt: true,
  createdAt: true,
  updatedAt: true,
  assignedTo: { select: { id: true, name: true, email: true } },
  followUps: {
    where: {
      status: { in: [...LEAD_LIST_OPEN_FOLLOW_UP_STATUSES] },
    },
    select: { status: true, dueAt: true },
  },
  quotes: {
    select: {
      id: true,
      quoteNumber: true,
      quoteName: true,
      status: true,
      grandTotal: true,
      version: true,
      createdAt: true,
      sentAt: true,
    },
    orderBy: { createdAt: "desc" as const },
    take: 5,
  },
  _count: {
    select: { quotes: true, messages: true, followUps: true, attachments: true },
  },
} satisfies Prisma.RfqSelect;