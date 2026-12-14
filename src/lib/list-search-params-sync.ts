/** Stable ordering for comparing list query strings. */
export function canonicalListSearch(search: string): string {
  const raw = search.startsWith("?") ? search.slice(1) : search;
  if (!raw.trim()) return "";
  const params = new URLSearchParams(raw);
  return [...params.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
}

export type ListSearchParamsEcho = "idle" | "ack_own" | "apply_external";

/**
 * Decide whether list filter state should follow a new URL from the router.
 * Guards debounced typing and in-flight router.replace from fighting user input.
 */
export function resolveListSearchParamsEcho(input: {
  incomingSearch: string;
  lastWrittenSearch: string;
  pendingWrittenSearch: string | null;
  /** Query string implied by committed (debounced) filter state. */
  committedSearch: string;
  queryDebounceActive: boolean;
}): ListSearchParamsEcho {
  const incoming = canonicalListSearch(input.incomingSearch);
  const lastWritten = canonicalListSearch(input.lastWrittenSearch);
  const pending =
    input.pendingWrittenSearch == null
      ? null
      : canonicalListSearch(input.pendingWrittenSearch);
  const committed = canonicalListSearch(input.committedSearch);

  if (pending != null) {
    if (incoming === pending) return "ack_own";
    if (input.queryDebounceActive) return "idle";
    if (incoming !== lastWritten && incoming !== committed) {
      return "apply_external";
    }
    return "idle";
  }

  if (input.queryDebounceActive) return "idle";

  if (incoming === committed) return "idle";

  if (incoming === lastWritten) return "idle";

  return "apply_external";
}