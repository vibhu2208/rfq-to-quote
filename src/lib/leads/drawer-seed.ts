import { queryOptions } from "@tanstack/react-query";
import type { LeadRow } from "@/components/leads/types";
import { fetchLeadDetail } from "@/lib/leads/lead-detail-query";
import { leadsKeys } from "@/lib/leads/query";

export type LeadDrawerDetailPlaceholder = ReturnType<
  typeof leadListRowToDrawerDetail
>;

/** Minimal drawer payload from an already-loaded leads list row (instant open). */
export function leadListRowToDrawerDetail(row: LeadRow) {
  return {
    id: row.id,
    leadNumber: row.leadNumber,
    channel: row.channel,
    subject: row.subject,
    rawText: row.rawText,
    customerName: row.customerName,
    customerCompany: row.customerCompany,
    customerEmail: row.customerEmail,
    customerPhone: row.customerPhone,
    category: row.category,
    parsedCategory: row.parsedCategory,
    parsedSpecs: null,
    productSelections: undefined,
    extractedRfqLineCount: row.extractedRfqLineCount ?? null,
    parseConfidence: row.parseConfidence ?? null,
    parseError: null,
    leadStage: row.leadStage,
    priority: row.priority,
    intakeKind: row.intakeKind,
    junkReason: row.junkReason,
    expectedValue: row.expectedValue,
    expectedClosureAt: row.expectedClosureAt,
    nextFollowUpAt: row.nextFollowUpAt,
    disqualifyReason: row.stageDetail,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    assignedTo: row.assignedTo,
    quotes: row.quotes.map((q) => ({
      id: q.id,
      quoteNumber: q.quoteNumber,
      status: q.status,
      grandTotal: q.grandTotal,
      version: q.version,
    })),
    activities: (row.activities ?? []).map((a) => ({
      id: a.id,
      type: a.type,
      title: a.title,
      body: a.body ?? "",
      createdAt: a.createdAt,
    })),
    followUps: [] as {
      id: string;
      type: string;
      status: string;
      dueAt: string;
      title: string;
      notes: string;
    }[],
    invoices: [] as unknown[],
  };
}

/** True when list-row `nextFollowUpAt` is in the past (placeholder overdue pill). */
export function isSeededNextFollowUpOverdue(
  nextFollowUpAt: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!nextFollowUpAt) return false;
  const dueMs = new Date(nextFollowUpAt).getTime();
  return Number.isFinite(dueMs) && dueMs < now.getTime();
}

/**
 * Drawer detail query — use `placeholderData` from a list row (never `setQueryData`),
 * so a 30s global `staleTime` does not skip `GET /api/leads/[id]?view=drawer`.
 */
export function leadDrawerDetailQueryOptions(
  leadId: string,
  opts?: {
    enabled?: boolean;
    placeholderData?: LeadDrawerDetailPlaceholder;
  }
) {
  return queryOptions({
    queryKey: leadsKeys.detail(leadId, "drawer"),
    queryFn: () => fetchLeadDetail(leadId, "drawer"),
    enabled: opts?.enabled ?? true,
    placeholderData: opts?.placeholderData,
  });
}