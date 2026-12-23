import type { FollowUpScope } from "@/lib/leads/follow-up-scope-cache";
import {
  resolveCachedFollowUpScopeItems,
  type FollowUpScopeItemCache,
} from "@/lib/leads/follow-up-scope-cache";

/** True when tab switch should show the global "Updating…" copy (cold load, no cache). */
export function followUpScopeShowsUpdatingLabel(
  scopeFetching: boolean,
  itemsLength: number
): boolean {
  return scopeFetching && itemsLength > 0;
}

/** Whether a scope change can paint cached rows before the network returns. */
export function followUpScopeHasWarmCache<T extends { status: string; dueAt: string | Date }>(
  cache: FollowUpScopeItemCache<T>,
  scope: FollowUpScope,
  now = new Date()
): boolean {
  return resolveCachedFollowUpScopeItems(cache, scope, now) != null;
}

/** Background revalidate when cache is warm — no blocking "Updating…" on pills. */
export function followUpScopeFetchUsesSilentRevalidate<
  T extends { status: string; dueAt: string | Date },
>(
  cache: FollowUpScopeItemCache<T>,
  scope: FollowUpScope,
  now = new Date()
): boolean {
  return followUpScopeHasWarmCache(cache, scope, now);
}