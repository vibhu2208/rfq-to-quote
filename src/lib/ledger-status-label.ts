/** Human-readable label for ledger / quote / invoice enum statuses (no raw UPPER_SNAKE_CASE). */
export function formatLedgerStatusLabel(status: string | null | undefined): string {
  const raw = String(status ?? "").trim();
  if (!raw) return "—";
  const words = raw
    .split("_")
    .filter(Boolean)
    .map((part) => part.toLowerCase())
    .join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}