import { endOfDay, startOfDay } from "date-fns";

export const FOLLOW_UP_SCOPES = ["pending", "today", "overdue", "all"] as const;
export type FollowUpScope = (typeof FOLLOW_UP_SCOPES)[number];

export function parseFollowUpScope(scope: string): FollowUpScope {
  return (FOLLOW_UP_SCOPES as readonly string[]).includes(scope)
    ? (scope as FollowUpScope)
    : "all";
}

function isOpenFollowUpStatus(status: string) {
  return status === "PENDING" || status === "OVERDUE";
}

/** Mirrors /api/leads/follow-ups scope filters for client-side derivation from cached "all". */
export function filterFollowUpsByScope<T extends { status: string; dueAt: string | Date }>(
  items: T[],
  scope: FollowUpScope,
  now = new Date()
): T[] {
  if (scope === "all") return items;
  if (scope === "overdue") {
    return items.filter((i) => i.status === "OVERDUE");
  }
  if (scope === "pending") {
    return items.filter((i) => isOpenFollowUpStatus(i.status));
  }
  const dayStart = startOfDay(now);
  const dayEnd = endOfDay(now);
  return items.filter((i) => {
    if (!isOpenFollowUpStatus(i.status)) return false;
    const due = i.dueAt instanceof Date ? i.dueAt : new Date(i.dueAt);
    return due >= dayStart && due <= dayEnd;
  });
}

export type FollowUpScopeItemCache<T> = Partial<Record<FollowUpScope, T[]>>;

export function resolveCachedFollowUpScopeItems<T extends { status: string; dueAt: string | Date }>(
  cache: FollowUpScopeItemCache<T>,
  scope: FollowUpScope,
  now = new Date()
): T[] | null {
  const direct = cache[scope];
  if (direct) return direct;
  if (scope !== "all" && cache.all) {
    return filterFollowUpsByScope(cache.all, scope, now);
  }
  return null;
}

export function invalidateFollowUpScopeCache<T>(cache: FollowUpScopeItemCache<T>) {
  for (const key of FOLLOW_UP_SCOPES) {
    delete cache[key];
  }
}