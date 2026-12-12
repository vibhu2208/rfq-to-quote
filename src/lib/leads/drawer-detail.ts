import { prisma } from "@/lib/prisma";
import { listLeadActivitiesForDrawer } from "@/lib/leads/activity";

const drawerQuoteRowSelect = {
  id: true,
  quoteNumber: true,
  status: true,
  grandTotal: true,
  version: true,
  needsAssistance: true,
  assistanceReason: true,
  lastBuyerReplyAt: true,
  lastReplyIntent: true,
  lastAnalysisSummary: true,
} as const;

const drawerQuoteMessageSelect = {
  id: true,
  subject: true,
  body: true,
  intent: true,
  analysis: true,
  createdAt: true,
  fromEmail: true,
} as const;

type DrawerQuoteRow = {
  id: string;
  quoteNumber: string;
  status: string;
  grandTotal: unknown;
  version: number;
  needsAssistance: boolean;
  assistanceReason: string;
  lastBuyerReplyAt: Date | null;
  lastReplyIntent: string | null;
  lastAnalysisSummary: string;
  messages?: Array<{
    id: string;
    subject: string;
    body: string;
    intent: string | null;
    analysis: unknown;
    createdAt: Date;
    fromEmail: string;
  }>;
};

export function quoteMayCarryNegotiationSignals(q: {
  status: string;
  needsAssistance: boolean;
  lastBuyerReplyAt: Date | null;
}) {
  return (
    q.status === "UNDER_NEGOTIATION" ||
    q.status === "REVISED" ||
    q.needsAssistance ||
    q.lastBuyerReplyAt != null
  );
}

/** Latest inbound message per quote (drawer shows at most one preview line). */
async function latestInboundMessagesForQuotes(quoteIds: string[]) {
  const unique = [...new Set(quoteIds)];
  if (!unique.length) return new Map<string, DrawerQuoteRow["messages"]>();

  const flagged = new Set<string>();
  const inboundOnly = await prisma.quoteMessage.groupBy({
    by: ["quoteId"],
    where: { quoteId: { in: unique }, direction: "IN" },
  });
  for (const row of inboundOnly) flagged.add(row.quoteId);

  const targetIds = [...flagged];
  if (!targetIds.length) return new Map<string, DrawerQuoteRow["messages"]>();

  const rows = await prisma.quoteMessage.findMany({
    where: { quoteId: { in: targetIds }, direction: "IN" },
    orderBy: { createdAt: "desc" },
    select: { quoteId: true, ...drawerQuoteMessageSelect },
  });

  const byQuote = new Map<string, NonNullable<DrawerQuoteRow["messages"]>>();
  for (const row of rows) {
    if (byQuote.has(row.quoteId)) continue;
    const { quoteId: _omit, ...message } = row;
    byQuote.set(row.quoteId, [message]);
  }
  return byQuote;
}

function mergeDraftQuote<T extends { id: string }>(
  quotes: T[],
  draft: T | null
): T[] {
  if (!draft || quotes.some((quote) => quote.id === draft.id)) return quotes;
  return [...quotes, { ...draft, messages: [] } as T];
}

export async function fetchDrawerLeadDetail(id: string) {
  const dbStart = performance.now();

  const [leadRow, activities, draft] = await Promise.all([
    prisma.rfq.findUnique({
      where: { id },
      select: {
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
        parsedSpecs: true,
        productSelections: true,
        parseConfidence: true,
        parseError: true,
        leadStage: true,
        priority: true,
        intakeKind: true,
        junkReason: true,
        expectedValue: true,
        expectedClosureAt: true,
        nextFollowUpAt: true,
        disqualifyReason: true,
        createdAt: true,
        updatedAt: true,
        assignedTo: { select: { id: true, name: true, email: true } },
        quotes: {
          orderBy: { createdAt: "desc" },
          take: 20,
          select: drawerQuoteRowSelect,
        },
        followUps: {
          where: { status: { in: ["PENDING", "OVERDUE"] } },
          orderBy: { dueAt: "asc" },
          take: 8,
          select: {
            id: true,
            type: true,
            status: true,
            dueAt: true,
            title: true,
            notes: true,
          },
        },
      },
    }),
    listLeadActivitiesForDrawer(id, 40),
    prisma.quote.findFirst({
      where: { rfqId: id, status: "DRAFT" },
      orderBy: { createdAt: "desc" },
      select: drawerQuoteRowSelect,
    }),
  ]);

  if (!leadRow) {
    return { lead: null, dbMs: performance.now() - dbStart };
  }

  const quoteList = leadRow.quotes as DrawerQuoteRow[];
  const messageTargets = [
    ...quoteList.filter(quoteMayCarryNegotiationSignals).map((q) => q.id),
    ...(draft ? [draft.id] : []),
  ];
  const messagesByQuote = await latestInboundMessagesForQuotes(messageTargets);

  const quotesWithMessages = quoteList.map((q) => {
    const messages = messagesByQuote.get(q.id);
    return messages ? { ...q, messages } : q;
  });

  let quotes = mergeDraftQuote(quotesWithMessages, draft as DrawerQuoteRow | null);
  if (draft) {
    const draftMessages = messagesByQuote.get(draft.id);
    if (draftMessages) {
      quotes = quotes.map((q) =>
        q.id === draft.id ? { ...q, messages: draftMessages } : q
      );
    }
  }

  const lead = {
    ...leadRow,
    quotes,
    activities,
    invoices: [] as unknown[],
  };

  return { lead, dbMs: performance.now() - dbStart };
}

/** Stable top-level keys returned for `view=drawer` (guard regressions in tests). */
export const DRAWER_LEAD_DETAIL_KEYS = [
  "id",
  "leadNumber",
  "channel",
  "subject",
  "rawText",
  "customerName",
  "customerCompany",
  "customerEmail",
  "customerPhone",
  "category",
  "parsedCategory",
  "parsedSpecs",
  "productSelections",
  "parseConfidence",
  "parseError",
  "leadStage",
  "priority",
  "intakeKind",
  "junkReason",
  "expectedValue",
  "expectedClosureAt",
  "nextFollowUpAt",
  "disqualifyReason",
  "createdAt",
  "updatedAt",
  "assignedTo",
  "quotes",
  "followUps",
  "activities",
  "invoices",
] as const;