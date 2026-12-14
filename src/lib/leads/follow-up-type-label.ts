const FOLLOW_UP_TYPE_LABELS: Record<string, string> = {
  EMAIL: "Email",
  CALL: "Call",
  TASK: "Task",
  WHATSAPP: "WhatsApp",
  MEETING: "Meeting",
};

/** Display label for follow-up TYPE values (badges, tables). */
export function formatFollowUpTypeLabel(type: string): string {
  const trimmed = String(type ?? "").trim();
  if (!trimmed) return "—";
  const mapped = FOLLOW_UP_TYPE_LABELS[trimmed.toUpperCase()];
  if (mapped) return mapped;
  return trimmed
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}