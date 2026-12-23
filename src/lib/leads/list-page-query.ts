import type { LeadStage, Prisma } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { LEAD_STAGES } from "@/lib/leads/constants";
import {
  collectLeadCategoryOptions,
  type LeadCategoryFacetRow,
} from "@/lib/leads/category-options";
import { leadExtractedRfqLineCount } from "@/lib/leads/extracted-rfq-display";
import { leadListSelect } from "@/lib/leads/list-select";
import { resolveLeadNextFollowUpAt } from "@/lib/leads/primary-open-follow-up";
import { leadListOrderBy, type LeadListSort } from "@/lib/leads/sort";

export type LeadListDbRow = Prisma.RfqGetPayload<{ select: typeof leadListSelect }>;

export type LeadListDraftQuote = {
  id: string;
  rfqId: string | null;
  quoteNumber: string;
  status: string;
  grandTotal: Prisma.Decimal | number;
  version: number;
  createdAt: Date;
  sentAt: Date | null;
};

function truncate(text: string, max: number) {
  if (!text || text.length <= max) return text || "";
  return `${text.slice(0, max).trimEnd()}…`;
}

export function slimLeadListRow<T extends { rawText: string }>(row: T) {
  return {
    ...row,
    rawText: truncate(row.rawText, 160),
    activities: [] as const,
  };
}

/** Avoids redundant `count()` when stage tab aggregates are already loaded. */
export function leadPageTotalFromStageGroups(
  stageGroups: { leadStage: LeadStage; _count: { _all: number } }[],
  activeStage: string | string[] | undefined
): number {
  const stages = Array.isArray(activeStage)
    ? activeStage.filter((s) => s && s !== "all")
    : activeStage && activeStage !== "all"
      ? [activeStage]
      : [];
  if (stages.length > 0) {
    let total = 0;
    for (const stage of stages) {
      total +=
        stageGroups.find((row) => row.leadStage === stage)?._count._all ?? 0;
    }
    return total;
  }
  let total = 0;
  for (const row of stageGroups) {
    total += row._count._all;
  }
  return total;
}

export function leadStageCountsFromGroups(
  stageGroups: { leadStage: LeadStage; _count: { _all: number } }[]
): Record<LeadStage, number> {
  const stageCounts = Object.fromEntries(LEAD_STAGES.map((s) => [s, 0])) as Record<
    LeadStage,
    number
  >;
  for (const row of stageGroups) {
    stageCounts[row.leadStage] = row._count._all;
  }
  return stageCounts;
}

export function leadIntakeKindCountsFromGroups(
  intakeGroups: { intakeKind: "REQUIREMENT" | "JUNK" | "SKIPPED"; _count: { _all: number } }[]
) {
  const intakeKindCounts = {
    REQUIREMENT: 0,
    JUNK: 0,
    SKIPPED: 0,
  };
  for (const row of intakeGroups) {
    intakeKindCounts[row.intakeKind] = row._count._all;
  }
  return intakeKindCounts;
}

export async function fetchLeadCategoryFacetRows(
  prisma: PrismaClient,
  where: Prisma.RfqWhereInput
): Promise<LeadCategoryFacetRow[]> {
  const [byCategory, byParsed] = await Promise.all([
    prisma.rfq.groupBy({
      by: ["category"],
      where,
    }),
    prisma.rfq.groupBy({
      by: ["parsedCategory"],
      where,
    }),
  ]);
  const rows: LeadCategoryFacetRow[] = [];
  for (const row of byCategory) {
    rows.push({ category: row.category, parsedCategory: null });
  }
  for (const row of byParsed) {
    rows.push({ category: null, parsedCategory: row.parsedCategory });
  }
  return rows;
}

export function newestDraftQuoteByLeadId(
  drafts: readonly LeadListDraftQuote[]
): Map<string, LeadListDraftQuote> {
  const newestDraft = new Map<string, LeadListDraftQuote>();
  for (const draft of drafts) {
    const rfqId = draft.rfqId;
    if (!rfqId || newestDraft.has(rfqId)) continue;
    newestDraft.set(rfqId, draft);
  }
  return newestDraft;
}

export function mapLeadListApiItem(
  row: LeadListDbRow,
  newestDraft: Map<string, LeadListDraftQuote>
) {
  const extractedRfqLineCount = leadExtractedRfqLineCount({
    parsedSpecs: null,
    rawText: row.rawText,
  });
  const { parseConfidence, followUps: openFollowUps, ...listRow } = row;
  const slim = slimLeadListRow(listRow);
  const followUps = openFollowUps.map((f) => ({
    status: f.status,
    dueAt: f.dueAt.toISOString(),
  }));
  const nextFollowUpAt = resolveLeadNextFollowUpAt({
    nextFollowUpAt: row.nextFollowUpAt,
    followUps,
  });
  const withFollowUp = {
    ...slim,
    nextFollowUpAt,
    extractedRfqLineCount,
    parseConfidence,
  };
  const draft = newestDraft.get(row.id);
  if (!draft || withFollowUp.quotes.some((quote) => quote.id === draft.id)) {
    return withFollowUp;
  }
  return {
    ...withFollowUp,
    quotes: [
      ...withFollowUp.quotes,
      {
        id: draft.id,
        quoteNumber: draft.quoteNumber,
        status: draft.status,
        grandTotal: draft.grandTotal,
        version: draft.version,
        createdAt: draft.createdAt,
        sentAt: draft.sentAt,
      },
    ],
  };
}

export async function fetchLeadsListGetPage(input: {
  prisma: PrismaClient;
  where: Prisma.RfqWhereInput;
  stageWhere: Prisma.RfqWhereInput;
  intakeBase: Prisma.RfqWhereInput;
  categoryFacetWhere: Prisma.RfqWhereInput;
  take: number;
  skip: number;
  sort: LeadListSort;
  sortDir: "asc" | "desc";
  activeStage: string | string[] | undefined;
  includeCounts: boolean;
  countsOnly: boolean;
  categoryExtra?: string;
}) {
  const {
    prisma,
    where,
    stageWhere,
    intakeBase,
    categoryFacetWhere,
    take,
    skip,
    sort,
    sortDir,
    activeStage,
    includeCounts,
    countsOnly,
    categoryExtra,
  } = input;

  const [items, stageGroups, intakeGroups, categoryFacetRows, totalWhenNoCounts] =
    await Promise.all([
      countsOnly
        ? Promise.resolve([] as LeadListDbRow[])
        : prisma.rfq.findMany({
            where,
            orderBy: leadListOrderBy(sort, sortDir),
            take,
            skip,
            select: leadListSelect,
          }),
      includeCounts || countsOnly
        ? prisma.rfq.groupBy({
            by: ["leadStage"],
            where: stageWhere,
            _count: { _all: true },
          })
        : Promise.resolve([]),
      includeCounts || countsOnly
        ? prisma.rfq.groupBy({
            by: ["intakeKind"],
            where: intakeBase,
            _count: { _all: true },
          })
        : Promise.resolve([]),
      countsOnly
        ? Promise.resolve([] as LeadCategoryFacetRow[])
        : fetchLeadCategoryFacetRows(prisma, categoryFacetWhere),
      !includeCounts && !countsOnly
        ? prisma.rfq.count({ where })
        : Promise.resolve(null as number | null),
    ]);

  const stageCounts = leadStageCountsFromGroups(
    stageGroups as { leadStage: LeadStage; _count: { _all: number } }[]
  );
  const intakeKindCounts = leadIntakeKindCountsFromGroups(
    intakeGroups as {
      intakeKind: "REQUIREMENT" | "JUNK" | "SKIPPED";
      _count: { _all: number };
    }[]
  );

  const total =
    includeCounts || countsOnly
      ? leadPageTotalFromStageGroups(
          stageGroups as { leadStage: LeadStage; _count: { _all: number } }[],
          activeStage
        )
      : (totalWhenNoCounts ?? 0);

  let apiItems: ReturnType<typeof mapLeadListApiItem>[] = [];
  if (!countsOnly) {
    if (items.length) {
      const leadIds = items.map((row) => row.id);
      const drafts = await prisma.quote.findMany({
        where: { rfqId: { in: leadIds }, status: "DRAFT" },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          rfqId: true,
          quoteNumber: true,
          status: true,
          grandTotal: true,
          version: true,
          createdAt: true,
          sentAt: true,
        },
      });
      const newestDraft = newestDraftQuoteByLeadId(drafts);
      apiItems = items.map((row) => mapLeadListApiItem(row, newestDraft));
    }
  }

  const categoryOptions = countsOnly
    ? []
    : collectLeadCategoryOptions(categoryFacetRows, categoryExtra);

  return {
    items: apiItems,
    total,
    stageCounts,
    intakeKindCounts,
    categoryOptions,
  };
}