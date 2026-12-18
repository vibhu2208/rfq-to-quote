import { LEAD_PRIORITY_LABELS } from "@/lib/leads/constants";
import { formatLedgerStatusLabel } from "@/lib/ledger-status-label";
import { formatTelemarketingInstant } from "@/lib/telemarketing/datetime";
import type { LeadPriority } from "@prisma/client";

export function csvEscape(value: unknown): string {
  const s = value == null ? "" : String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Matches leads table / drawer `formatLeadCompactTimestamp` (IST). */
export function formatLeadExportCreatedAt(date: Date): string {
  return formatTelemarketingInstant(date, { withTime: true });
}

export function formatLeadExportPriority(
  priority: LeadPriority | string | null | undefined
): string {
  if (priority == null || priority === "") return "";
  const key = priority as LeadPriority;
  return LEAD_PRIORITY_LABELS[key] ?? String(priority);
}

export function formatLeadExportQuoteStatus(status: string): string {
  const label = formatLedgerStatusLabel(status);
  return label === "—" ? String(status) : label;
}

export function formatLeadExportQuote(input: {
  quoteNumber: string;
  status: string;
}): string {
  return `${input.quoteNumber} (${formatLeadExportQuoteStatus(input.status)})`;
}