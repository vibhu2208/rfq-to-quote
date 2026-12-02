import type { LeadsWorkbenchUrlState } from "@/lib/leads/query";
import {
  canonicalSearch,
  leadsAddressBarSearch,
  parseLeadsWorkbenchSearchParams,
} from "@/lib/leads/query";

/** Survives LeadsWorkbenchInner remounts within the same browser tab. */
const filterStateByPath = new Map<string, LeadsWorkbenchUrlState>();

const bootstrapDedupe = new Map<string, number>();
const BOOTSTRAP_DEDUPE_MS = 8_000;

export function persistLeadsWorkbenchFilterState(
  pathname: string,
  state: LeadsWorkbenchUrlState
): void {
  filterStateByPath.set(pathname, state);
}

export function resolveLeadsWorkbenchMountState(
  pathname: string,
  presetQuery?: Record<string, string>,
  ssrFallback?: URLSearchParams
): LeadsWorkbenchUrlState {
  const barSearch = leadsAddressBarSearch();
  const barState = parseLeadsWorkbenchSearchParams(
    new URLSearchParams(barSearch),
    presetQuery
  );
  if (typeof window !== "undefined" && barSearch.trim()) {
    return barState;
  }
  const persisted = filterStateByPath.get(pathname);
  if (persisted) return persisted;
  return parseLeadsWorkbenchSearchParams(
    ssrFallback ?? new URLSearchParams(),
    presetQuery
  );
}

/** Skip a redundant list bootstrap when the same filters were just kicked. */
export function shouldDedupeLeadsListBootstrap(
  pathname: string,
  filterKey: string
): boolean {
  const key = `${pathname}|${canonicalSearch(filterKey)}`;
  const now = Date.now();
  const prev = bootstrapDedupe.get(key);
  if (prev != null && now - prev < BOOTSTRAP_DEDUPE_MS) {
    return true;
  }
  bootstrapDedupe.set(key, now);
  return false;
}

export function recordLeadsListBootstrap(
  pathname: string,
  filterKey: string
): void {
  const key = `${pathname}|${canonicalSearch(filterKey)}`;
  bootstrapDedupe.set(key, Date.now());
}