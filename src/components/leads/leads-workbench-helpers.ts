import { formatDistanceToNowStrict } from "date-fns";
import type { LeadRow } from "@/components/leads/types";
import { LEAD_COLUMNS, type LeadColumnId } from "@/lib/leads/constants";
import { leadSlaDisplayLabel } from "@/lib/leads/sla-display";
import { leadHasAnyQuote } from "@/lib/leads/sla-status";
import { formatTelemarketingInstant } from "@/lib/telemarketing/datetime";
import type { LeadStage } from "@prisma/client";

export const COLUMN_LABELS: Record<LeadColumnId, string> = {
  leadId: "Lead / Source",
  leadContact: "Contact",
  requirement: "Requirement",
  stage: "Stage",
  priority: "Priority",
  quoteDetails: "Quotes",
  assignedTo: "Owner",
  createdAt: "Date",
  updatedAt: "Updated",
  expected: "Expected revert",
  nextFollowUp: "Follow-up",
  sla: "SLA",
  actions: "Actions",
};

export const COLUMN_HEADER_TOOLTIPS: Partial<Record<LeadColumnId, string>> = {
  createdAt: "Date the lead was created",
  expected: "Expected time of revert",
};

/** Minimum total table width (rem) for default columns + checkbox; enables horizontal scroll instead of header overlap. */
export const LEADS_TABLE_MIN_WIDTH_REM = 80 as const;

/**
 * Tailwind class for the leads list table minimum width.
 * Must stay in sync with {@link LEADS_TABLE_MIN_WIDTH_REM} (literal for Tailwind scan).
 */
export const leadsTableMinWidthClass = "min-w-[80rem]" as const;

/** Fixed column widths (rem) for table-layout: fixed — percentage widths ignore min-width on cells. */
export const LEADS_COLUMN_HEADER_MIN_WIDTH_REM: Partial<
  Record<LeadColumnId, number>
> = {
  expected: 9.5,
  nextFollowUp: 7.25,
};

/** Header label wrapping — wide titles (Expected revert / Follow-up) must not overlap neighbors. */
export function leadColumnHeaderLabelClass(
  col: LeadColumnId,
  filterOn?: boolean
): string {
  const emphasis = filterOn
    ? "font-bold text-dark-primary"
    : "font-semibold text-dark-primary/80";
  if (col === "expected" || col === "nextFollowUp") {
    return `block min-w-0 flex-1 whitespace-normal break-words text-[10px] leading-snug sm:text-[11px] ${emphasis}`;
  }
  return `min-w-0 flex-1 truncate whitespace-nowrap leading-tight ${emphasis}`;
}

/** Compact IST timestamp for leads table cells. */
export function formatLeadCompactTimestamp(
  value: string | null | undefined
): string {
  if (!value) return "—";
  try {
    return formatTelemarketingInstant(value, { withTime: true });
  } catch {
    return "—";
  }
}

export function quotePopoverTitle(input: {
  quoteNumber: string;
  quoteName?: string | null;
}): string {
  const name = input.quoteName?.trim();
  return name || "Untitled quote";
}

/** Per-column table classes: fixed layout + hide secondary cols on smaller screens. */
export const COLUMN_CELL_CLASS: Record<LeadColumnId, string> = {
  leadId: "min-w-0 w-[26%] overflow-hidden sm:w-[16%] lg:w-[13%]",
  leadContact: "min-w-0 w-[30%] overflow-hidden sm:w-[20%] lg:w-[16%]",
  requirement: "min-w-0 w-[22%] overflow-hidden sm:w-[14%] lg:w-[12%]",
  stage: "min-w-0 w-[14%] overflow-hidden sm:w-[12%] lg:w-[10%]",
  priority:
    "hidden min-w-0 overflow-hidden sm:table-cell sm:min-w-[5.25rem] sm:w-[10%] lg:w-[8%]",
  quoteDetails: "hidden min-w-0 overflow-visible sm:table-cell sm:w-[15%] lg:w-[12%]",
  assignedTo: "hidden min-w-0 overflow-hidden md:table-cell md:w-[12%] lg:w-[11%]",
  createdAt: "min-w-0 w-[12%] overflow-hidden sm:w-[10%] lg:w-[8%]",
  updatedAt: "hidden min-w-0 overflow-hidden xl:table-cell xl:w-[8%]",
  expected:
    "hidden overflow-hidden lg:table-cell lg:w-[9.5rem] lg:min-w-[9.5rem]",
  nextFollowUp:
    "hidden overflow-hidden md:table-cell md:w-[7.25rem] md:min-w-[7.25rem]",
  sla: "hidden min-w-0 overflow-hidden xl:table-cell xl:w-[5%]",
  actions: "min-w-0 w-[14%] overflow-hidden sm:w-[12%] lg:w-[10%]",
};

export function isQuoteActivity(type: string, title: string) {
  return (
    type.startsWith("QUOTE_") ||
    /\bquote\b/i.test(title) ||
    /\bquotation\b/i.test(title)
  );
}

export function recentActivityItems(row: LeadRow) {
  const activities = row.activities || [];
  const quoteActivities = activities.filter((a) =>
    isQuoteActivity(a.type, a.title || "")
  );
  const items =
    quoteActivities.length > 0 ? quoteActivities : activities;
  return items.slice(0, 20);
}

export function fixedPopoverCoords(
  el: HTMLElement,
  width: number,
  estimatedHeight: number
) {
  const rect = el.getBoundingClientRect();
  const left = Math.min(rect.left, window.innerWidth - width - 12);
  const spaceBelow = window.innerHeight - rect.bottom;
  const top =
    spaceBelow < estimatedHeight && rect.top > estimatedHeight
      ? Math.max(12, rect.top - estimatedHeight - 6)
      : rect.bottom + 6;
  return { top, left: Math.max(12, left) };
}

export function relativeTime(value: string | null | undefined) {
  if (!value) return "—";
  try {
    return formatDistanceToNowStrict(new Date(value), { addSuffix: true });
  } catch {
    return "—";
  }
}

export function money(value: string | number | null | undefined) {
  if (value == null || value === "") return "—";
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}

export function slaLabel(row: LeadRow) {
  return leadSlaDisplayLabel({
    slaDueAt: row.slaDueAt,
    leadStage: row.leadStage as LeadStage,
    intakeKind: row.intakeKind,
    archivedAt: row.archivedAt ?? null,
    hasQuote: leadHasAnyQuote(row),
  });
}

/**
 * Date presets count as an active filter once they affect the list.
 * "custom" only counts after at least one bound date is applied — opening the
 * picker with blank fields must not badge Follow-up / inflate the toolbar count.
 */
export type LeadsListFilterState = {
  q: string;
  stage: string;
  priority: string;
  channel: string;
  assignee: string;
  category: string;
  datePreset: string;
  dateFrom?: string;
  dateTo?: string;
  slaStatus: string;
  openRfq?: boolean;
};

export function leadsListFiltersActive(state: LeadsListFilterState): boolean {
  return Boolean(
    state.q.trim() ||
      state.stage ||
      state.priority ||
      state.channel ||
      state.assignee ||
      state.category.trim() ||
      state.slaStatus ||
      state.openRfq ||
      isDatePresetFilterActive(state.datePreset, state.dateFrom, state.dateTo)
  );
}

export function isDatePresetFilterActive(
  datePreset: string,
  dateFrom = "",
  dateTo = ""
): boolean {
  if (!datePreset || datePreset === "all") return false;
  if (datePreset === "custom") {
    return Boolean(dateFrom.trim() || dateTo.trim());
  }
  return true;
}

/** Reject a custom range whose From is after To. One-sided ranges are allowed. */
export function customDateRangeError(from: string, to: string): string | null {
  const start = from.trim();
  const end = to.trim();
  if (!start || !end) return null;
  if (start > end) return "From date must be on or before the To date.";
  return null;
}

/** Column visibility follows the checkbox list. Nothing is forced back in. */
export function visibleLeadColumns(selected: readonly string[]): LeadColumnId[] {
  const allowed = new Set(selected);
  return LEAD_COLUMNS.filter((col) => allowed.has(col));
}

export type LeadOwnerOption = {
  id: string;
  name: string;
  email: string;
};

export function leadOwnerLabel(
  user?: { name?: string | null; email?: string | null } | null
) {
  return user?.name?.trim() || user?.email?.trim() || "Unassigned";
}

export function leadOwnerInitials(
  user?: { name?: string | null; email?: string | null } | null
) {
  const label = leadOwnerLabel(user);
  if (label === "Unassigned") return "";
  const parts = label.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
  }
  return label.slice(0, 2).toUpperCase();
}

/** Keep the current owner selectable even if they are missing from the org list. */
export function leadOwnerOptions(
  users: readonly LeadOwnerOption[],
  current?: LeadOwnerOption | null
): LeadOwnerOption[] {
  if (!current?.id) return [...users];
  if (users.some((user) => user.id === current.id)) return [...users];
  return [current, ...users];
}

const SAVED_VIEW_FILTER_KEYS = [
  "q",
  "stage",
  "priority",
  "channel",
  "assignee",
  "category",
  "datePreset",
  "dateFrom",
  "dateTo",
  "slaStatus",
] as const;

function normalizeSavedFilter(key: string, value: unknown): string {
  const text = String(value ?? "").trim();
  if (key === "datePreset" && (text === "" || text === "all")) return "all";
  return text;
}

/** True when the live toolbar still matches the saved view's filters. */
export function savedViewFiltersMatch(
  saved: Record<string, unknown>,
  current: Record<string, string>
): boolean {
  return SAVED_VIEW_FILTER_KEYS.every(
    (key) => normalizeSavedFilter(key, saved[key]) === normalizeSavedFilter(key, current[key])
  );
}

/** Prefer the newest draft so Continue quote does not open a sent revision by mistake. */
export function continueQuoteTarget<T extends { id: string; status: string }>(
  quotes: readonly T[]
): T | null {
  if (!quotes.length) return null;
  return quotes.find((q) => q.status === "DRAFT") ?? quotes[0];
}
