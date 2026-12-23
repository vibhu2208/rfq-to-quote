/** Catalog cost is considered set only when strictly positive (matches list/detail em dash). */
export function productCostIsStored(cost: number | null | undefined): boolean {
  return cost != null && Number.isFinite(cost) && cost > 0;
}

/** Pre-fill Cost input: unset / zero storage shows blank, not `"0"`. */
export function productCostFormValue(cost: number | null | undefined): string {
  if (!productCostIsStored(cost)) return "";
  return String(cost);
}

/**
 * Parse Cost for API payloads. Blank → `null` (unset). Explicit `0` → `0`.
 * Invalid negative / non-numeric input → `null` (client validation should block submit).
 */
export function parseProductOptionalCost(value: string): number | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (raw === "-" || raw === "+") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

export type ProductCostPatchDecision =
  | { action: "omit" }
  | { action: "set"; value: number | null };

/**
 * PATCH cost field: omit when still unset so unrelated edits do not write `0`.
 * Send `null` when clearing a previously set cost.
 */
export function productCostPatchDecision(
  formCost: string,
  originalCost: number | null | undefined
): ProductCostPatchDecision {
  const parsed = parseProductOptionalCost(formCost);
  const wasStored = productCostIsStored(originalCost);
  if (parsed === null) {
    if (!wasStored) return { action: "omit" };
    return { action: "set", value: null };
  }
  return { action: "set", value: parsed };
}