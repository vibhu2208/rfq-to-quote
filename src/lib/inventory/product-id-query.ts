/** Parse comma-separated product ids from /api/inventory/balances?productIds= */
export function parseInventoryProductIdsParam(
  raw: string | null
): string[] | undefined {
  if (raw == null || raw.trim() === "") return undefined;
  const ids = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))];
  if (ids.length === 0) return undefined;
  return ids.length > 750 ? ids.slice(0, 750) : ids;
}