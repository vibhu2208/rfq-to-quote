export const RFQ_CATALOG_SEARCH_DEBOUNCE_MS = 280;

export type RfqCatalogSearchOutcome =
  | { kind: "settled"; requestId: number; products: unknown[] }
  | { kind: "aborted" }
  | { kind: "stale" }
  | { kind: "http_error"; requestId: number; message: string }
  | { kind: "network_error"; requestId: number; message: string };

export function rfqCatalogSearchRequestSettles(
  requestId: number,
  currentId: number
): boolean {
  return requestId === currentId;
}

export function rfqCatalogSearchShouldClearLoading(
  outcome: RfqCatalogSearchOutcome
): boolean {
  return outcome.kind !== "stale" && outcome.kind !== "aborted";
}

/** Maps fetch result + guards to a single outcome for UI + tests. */
export function rfqCatalogSearchOutcomeFromResponse(input: {
  requestId: number;
  currentId: number;
  aborted: boolean;
  ok: boolean;
  rows: unknown;
  fallbackMessage?: string;
}): RfqCatalogSearchOutcome {
  if (input.aborted) return { kind: "aborted" };
  if (!rfqCatalogSearchRequestSettles(input.requestId, input.currentId)) {
    return { kind: "stale" };
  }
  if (!input.ok) {
    return {
      kind: "http_error",
      requestId: input.requestId,
      message: input.fallbackMessage || "Could not search catalog",
    };
  }
  const products = Array.isArray(input.rows) ? input.rows : [];
  return { kind: "settled", requestId: input.requestId, products };
}