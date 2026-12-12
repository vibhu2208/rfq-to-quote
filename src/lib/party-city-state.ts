const PLACEHOLDER_VALUES = new Set(["-", "—", "n/a", "na", "null", "undefined"]);

function isPlaceholder(part: string | null | undefined): boolean {
  const trimmed = String(part ?? "").trim();
  if (!trimmed) return true;
  return PLACEHOLDER_VALUES.has(trimmed.toLowerCase());
}

/** Join city and state for party lists, omitting empty and placeholder values. */
export function formatPartyCityState(
  city: string | null | undefined,
  state: string | null | undefined
): string {
  const parts = [city, state].filter((part) => !isPlaceholder(part));
  return parts.length > 0 ? parts.join(", ") : "—";
}