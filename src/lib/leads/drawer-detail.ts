import { Prisma, type LeadActivityType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { enrichLeadActivitiesForDisplay } from "@/lib/leads/enrich-lead-activities";

const drawerQuoteRowSelect = {
  id: true,
  quoteNumber: true,
  quoteName: true,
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

function mergeDraftQuote<T extends { id: string }>(
  quotes: T[],
  draft: T | null
): T[] {
  if (!draft || quotes.some((quote) => quote.id === draft.id)) return quotes;
  return [...quotes, { ...draft, messages: [] } as T];
}

type DrawerInboundRow = {
  quoteId: string;
  message: {
    id: string;
    subject: string;
    body: string;
    intent: string | null;
    analysis: unknown;
    createdAt: string;
    fromEmail: string;
  };
};

type DrawerSqlPayload = {
  lead: {
    id: string;
    leadNumber: string;
    channel: string;
    subject: string;
    rawText: string;
    customerName: string;
    customerCompany: string;
    customerEmail: string;
    customerPhone: string;
    category: string;
    parsedCategory: string | null;
    parsedSpecs: unknown;
    productSelections: unknown;
    parseConfidence: number | null;
    parseError: string | null;
    leadStage: string;
    priority: string;
    intakeKind: string;
    junkReason: string;
    expectedValue: unknown;
    expectedClosureAt: string | null;
    nextFollowUpAt: string | null;
    disqualifyReason: string;
    createdAt: string;
    updatedAt: string;
    assignedTo: { id: string; name: string; email: string } | null;
    quotes: Array<{
      id: string;
      quoteNumber: string;
      status: string;
      grandTotal: unknown;
      version: number;
      needsAssistance: boolean;
      assistanceReason: string;
      lastBuyerReplyAt: string | null;
      lastReplyIntent: string | null;
      lastAnalysisSummary: string;
    }>;
    followUps: Array<{
      id: string;
      type: string;
      status: string;
      dueAt: string;
      title: string;
      notes: string;
    }>;
  } | null;
  activities: Array<{
    id: string;
    type: string;
    title: string;
    body: string;
    meta?: unknown;
    createdAt: string;
  }>;
  draftQuote: {
    id: string;
    quoteNumber: string;
    status: string;
    grandTotal: unknown;
    version: number;
    needsAssistance: boolean;
    assistanceReason: string;
    lastBuyerReplyAt: string | null;
    lastReplyIntent: string | null;
    lastAnalysisSummary: string;
  } | null;
  inboundMessages: DrawerInboundRow[];
};

function parseInstant(value: string | null): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export type DrawerLeadDetail = {
  id: string;
  leadNumber: string;
  channel: string;
  subject: string;
  rawText: string;
  customerName: string;
  customerCompany: string;
  customerEmail: string;
  customerPhone: string;
  category: string;
  parsedCategory: string | null;
  parsedSpecs: unknown;
  productSelections: unknown;
  parseConfidence: number | null;
  parseError: string | null;
  leadStage: string;
  priority: string;
  intakeKind: string;
  junkReason: string;
  expectedValue: unknown;
  expectedClosureAt: Date | null;
  nextFollowUpAt: Date | null;
  disqualifyReason: string;
  createdAt: Date;
  updatedAt: Date;
  assignedTo: { id: string; name: string; email: string } | null;
  quotes: DrawerQuoteRow[];
  followUps: Array<{
    id: string;
    type: string;
    status: string;
    dueAt: Date;
    title: string;
    notes: string;
  }>;
  activities: Array<{
    id: string;
    type: string;
    title: string;
    body: string;
    meta?: unknown;
    createdAt: Date;
  }>;
  invoices: unknown[];
};

/** Maps one combined SQL payload into the drawer lead object (unit-tested). */
export function assembleDrawerLeadFromSqlPayload(
  payload: DrawerSqlPayload
): { lead: DrawerLeadDetail | null } {
  if (!payload.lead) return { lead: null };

  const inboundByQuote = new Map<string, DrawerQuoteRow["messages"]>();
  for (const row of payload.inboundMessages) {
    inboundByQuote.set(row.quoteId, [
      {
        ...row.message,
        createdAt: new Date(row.message.createdAt),
      },
    ]);
  }

  const quoteList = payload.lead.quotes.map((q) => {
    const base: DrawerQuoteRow = {
      ...q,
      lastBuyerReplyAt: parseInstant(q.lastBuyerReplyAt),
      lastReplyIntent: q.lastReplyIntent,
    };
    if (!quoteMayCarryNegotiationSignals(base)) return base;
    const messages = inboundByQuote.get(q.id);
    return messages ? { ...base, messages } : base;
  });

  const draftRaw = payload.draftQuote;
  const draft = draftRaw
    ? ({
        ...draftRaw,
        lastBuyerReplyAt: parseInstant(draftRaw.lastBuyerReplyAt),
      } as DrawerQuoteRow)
    : null;

  let quotes = mergeDraftQuote(quoteList, draft);
  if (draft) {
    const draftMessages = inboundByQuote.get(draft.id);
    if (draftMessages) {
      quotes = quotes.map((q) =>
        q.id === draft.id ? { ...q, messages: draftMessages } : q
      );
    }
  }

  const lead: DrawerLeadDetail = {
    id: payload.lead.id,
    leadNumber: payload.lead.leadNumber,
    channel: payload.lead.channel,
    subject: payload.lead.subject,
    rawText: payload.lead.rawText,
    customerName: payload.lead.customerName,
    customerCompany: payload.lead.customerCompany,
    customerEmail: payload.lead.customerEmail,
    customerPhone: payload.lead.customerPhone,
    category: payload.lead.category,
    parsedCategory: payload.lead.parsedCategory,
    parsedSpecs: payload.lead.parsedSpecs,
    productSelections: payload.lead.productSelections,
    parseConfidence: payload.lead.parseConfidence,
    parseError: payload.lead.parseError,
    leadStage: payload.lead.leadStage,
    priority: payload.lead.priority,
    intakeKind: payload.lead.intakeKind,
    junkReason: payload.lead.junkReason,
    expectedValue: payload.lead.expectedValue,
    expectedClosureAt: parseInstant(payload.lead.expectedClosureAt),
    nextFollowUpAt: parseInstant(payload.lead.nextFollowUpAt),
    disqualifyReason: payload.lead.disqualifyReason,
    createdAt: new Date(payload.lead.createdAt),
    updatedAt: new Date(payload.lead.updatedAt),
    assignedTo: payload.lead.assignedTo,
    quotes,
    followUps: payload.lead.followUps.map((f) => ({
      ...f,
      dueAt: new Date(f.dueAt),
    })),
    activities: payload.activities.map((a) => ({
      id: a.id,
      type: a.type,
      title: a.title,
      body: a.body,
      meta: a.meta,
      createdAt: new Date(a.createdAt),
    })),
    invoices: [],
  };

  return { lead };
}

export async function fetchDrawerLeadDetail(id: string) {
  const dbStart = performance.now();

  const rows = await prisma.$queryRaw<Array<{ payload: DrawerSqlPayload }>>(Prisma.sql`
    SELECT json_build_object(
      'lead',
      (
        SELECT json_build_object(
          'id', r.id,
          'leadNumber', r."leadNumber",
          'channel', r.channel::text,
          'subject', r.subject,
          'rawText', r."rawText",
          'customerName', r."customerName",
          'customerCompany', r."customerCompany",
          'customerEmail', r."customerEmail",
          'customerPhone', r."customerPhone",
          'category', r.category,
          'parsedCategory', r."parsedCategory",
          'parsedSpecs', r."parsedSpecs",
          'productSelections', r."productSelections",
          'parseConfidence', r."parseConfidence",
          'parseError', r."parseError",
          'leadStage', r."leadStage"::text,
          'priority', r.priority::text,
          'intakeKind', r."intakeKind"::text,
          'junkReason', r."junkReason",
          'expectedValue', r."expectedValue",
          'expectedClosureAt', r."expectedClosureAt",
          'nextFollowUpAt', r."nextFollowUpAt",
          'disqualifyReason', r."disqualifyReason",
          'createdAt', r."createdAt",
          'updatedAt', r."updatedAt",
          'assignedTo',
          CASE
            WHEN u.id IS NULL THEN NULL
            ELSE json_build_object('id', u.id, 'name', u.name, 'email', u.email)
          END,
          'quotes', COALESCE((
            SELECT json_agg(sub.q_row ORDER BY sub."createdAt" DESC)
            FROM (
              SELECT json_build_object(
                'id', q.id,
                'quoteNumber', q."quoteNumber",
                'quoteName', q."quoteName",
                'status', q.status::text,
                'grandTotal', q."grandTotal",
                'version', q.version,
                'needsAssistance', q."needsAssistance",
                'assistanceReason', q."assistanceReason",
                'lastBuyerReplyAt', q."lastBuyerReplyAt",
                'lastReplyIntent', q."lastReplyIntent"::text,
                'lastAnalysisSummary', q."lastAnalysisSummary",
                'createdAt', q."createdAt"
              ) AS q_row,
              q."createdAt" AS "createdAt"
              FROM "Quote" q
              WHERE q."rfqId" = r.id
              ORDER BY q."createdAt" DESC
              LIMIT 20
            ) sub
          ), '[]'::json),
          'followUps', COALESCE((
            SELECT json_agg(fs.f_row ORDER BY fs."dueAt" ASC)
            FROM (
              SELECT json_build_object(
                'id', f.id,
                'type', f.type::text,
                'status', f.status::text,
                'dueAt', f."dueAt",
                'title', f.title,
                'notes', f.notes
              ) AS f_row,
              f."dueAt" AS "dueAt"
              FROM "LeadFollowUp" f
              WHERE f."rfqId" = r.id
                AND f.status IN ('PENDING', 'OVERDUE')
              ORDER BY f."dueAt" ASC
              LIMIT 8
            ) fs
          ), '[]'::json)
        )
        FROM "Rfq" r
        LEFT JOIN "User" u ON u.id = r."assignedToUserId"
        WHERE r.id = ${id}
      ),
      'activities', COALESCE((
        SELECT json_agg(json_build_object(
          'id', a.id,
          'type', a.type::text,
          'title', a.title,
          'body', a.body,
          'meta', a.meta,
          'createdAt', a."createdAt"
        ) ORDER BY a."createdAt" DESC)
        FROM (
          SELECT *
          FROM "LeadActivity" a
          WHERE a."rfqId" = ${id}
          ORDER BY a."createdAt" DESC
          LIMIT 40
        ) a
      ), '[]'::json),
      'draftQuote', (
        SELECT json_build_object(
          'id', q.id,
          'quoteNumber', q."quoteNumber",
          'quoteName', q."quoteName",
          'status', q.status::text,
          'grandTotal', q."grandTotal",
          'version', q.version,
          'needsAssistance', q."needsAssistance",
          'assistanceReason', q."assistanceReason",
          'lastBuyerReplyAt', q."lastBuyerReplyAt",
          'lastReplyIntent', q."lastReplyIntent"::text,
          'lastAnalysisSummary', q."lastAnalysisSummary"
        )
        FROM "Quote" q
        WHERE q."rfqId" = ${id}
          AND q.status = 'DRAFT'
        ORDER BY q."createdAt" DESC
        LIMIT 1
      ),
      'inboundMessages', COALESCE((
        SELECT json_agg(json_build_object(
          'quoteId', m."quoteId",
          'message', json_build_object(
            'id', m.id,
            'subject', m.subject,
            'body', m.body,
            'intent', m.intent::text,
            'analysis', m.analysis,
            'createdAt', m."createdAt",
            'fromEmail', m."fromEmail"
          )
        ))
        FROM (
          SELECT DISTINCT ON (qm."quoteId")
            qm."quoteId",
            qm.id,
            qm.subject,
            qm.body,
            qm.intent,
            qm.analysis,
            qm."createdAt",
            qm."fromEmail"
          FROM "QuoteMessage" qm
          INNER JOIN "Quote" q ON q.id = qm."quoteId"
          WHERE q."rfqId" = ${id}
            AND qm.direction = 'IN'
          ORDER BY qm."quoteId", qm."createdAt" DESC
        ) m
      ), '[]'::json)
    ) AS payload
  `);

  const payload = rows[0]?.payload;
  const assembled = payload ? assembleDrawerLeadFromSqlPayload(payload) : { lead: null };

  if (assembled.lead) {
    const enriched = await enrichLeadActivitiesForDisplay(
      assembled.lead.activities.map((a) => ({
        ...a,
        type: a.type as LeadActivityType,
        meta: a.meta ?? null,
        actor: null,
      }))
    );
    assembled.lead.activities = enriched.map((a) => ({
      id: a.id,
      type: a.type,
      title: a.title,
      body: a.body,
      meta: a.meta,
      createdAt: a.createdAt,
    }));
  }

  return { lead: assembled.lead, dbMs: performance.now() - dbStart };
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

export { drawerQuoteMessageSelect, drawerQuoteRowSelect };