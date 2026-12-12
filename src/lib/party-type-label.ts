/** Display label for party / client type values (does not change stored DB values). */
export function formatPartyTypeLabel(type: string | null | undefined): string {
  const raw = String(type ?? "").trim();
  if (!raw) return "";
  if (raw.toLowerCase() === "unregister") return "Unregistered";
  return raw;
}