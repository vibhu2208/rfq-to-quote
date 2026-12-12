const FOLLOW_UP_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  OVERDUE: "Overdue",
  DONE: "Completed",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

/** Display label for follow-up STATUS values (tables, badges). */
export function formatFollowUpStatusLabel(status: string): string {
  const trimmed = String(status ?? "").trim();
  if (!trimmed) return "—";
  const mapped = FOLLOW_UP_STATUS_LABELS[trimmed.toUpperCase()];
  if (mapped) return mapped;
  return trimmed
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}