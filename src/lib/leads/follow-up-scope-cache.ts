import { istDayBounds } from "@/lib/datetime/ist-day-bounds";

export const FOLLOW_UP_SCOPES = ["pending", "today", "overdue", "all"] as const;
export type FollowUpScope = (typeof FOLLOW_UP_SCOPES)[number];

/** Client/list cache identity so one actor never reuses another actor's follow-up rows. */
export function followUpAccessCacheKey(
  userId: string,
  canViewAllLeads: boolean
): string {
  return `${userId}:${canViewAllLeads ? "all" : "own"}`;
}

export function parseFollowUpScope(
  scope: string | null | undefined
): FollowUpScope {
  const normalized = (scope ?? "").trim().toLowerCase();
  return (FOLLOW_UP_SCOPES as readonly string[]).includes(normalized)
    ? (normalized as FollowUpScope)
    : "pending";
}

/** True when the address bar `scope` should be replaced with the normalized value. */
export function followUpScopeUrlNeedsNormalize(
  scope: string | null | undefined
): boolean {
  const raw = (scope ?? "").trim();
  if (!raw) return false;
  return raw.toLowerCase() !== parseFollowUpScope(scope);
}

/** Query filters for `listFollowUps`, mirroring GET /api/leads/follow-ups. */
export function followUpListQueryForScope(
  scope: FollowUpScope,
  now = new Date()
): {
  status?: ("PENDING" | "OVERDUE")[];
  dueAfter?: Date;
  dueBefore?: Date;
} {
  if (scope === "today") {
    const { startOfDayUtc, endOfDayUtc } = istDayBounds(now);
    return {
      status: ["PENDING", "OVERDUE"],
      dueAfter: startOfDayUtc,
      dueBefore: endOfDayUtc,
    };
  }
  if (scope === "overdue") {
    return { status: ["OVERDUE"] };
  }
  if (scope === "pending") {
    return { status: ["PENDING", "OVERDUE"] };
  }
  return {};
}

export function followUpScopeUrl(scope: FollowUpScope, pathname = "/leads/follow-ups") {
  return `${pathname}?scope=${encodeURIComponent(scope)}`;
}

/** Keeps the address bar in sync without a full navigation (instant tab switching). */
export function replaceFollowUpScopeHistory(
  scope: FollowUpScope,
  pathname = "/leads/follow-ups"
) {
  if (typeof window === "undefined") return;
  const next = followUpScopeUrl(scope, pathname);
  if (window.location.pathname + window.location.search === next) return;
  window.history.replaceState(window.history.state, "", next);
}

function isOpenFollowUpStatus(status: string) {
  return status === "PENDING" || status === "OVERDUE";
}

/** Enforce scope bounds on a fetched list (guards SSR / cache / stale rows). */
export function followUpItemsForScope<T extends { status: string; dueAt: string | Date }>(
  items: T[],
  scope: FollowUpScope,
  now = new Date()
): T[] {
  return filterFollowUpsByScope(items, scope, now);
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
  const { startOfDayUtc, endOfDayUtc } = istDayBounds(now);
  return items.filter((i) => {
    if (!isOpenFollowUpStatus(i.status)) return false;
    const due = i.dueAt instanceof Date ? i.dueAt : new Date(i.dueAt);
    return due >= startOfDayUtc && due <= endOfDayUtc;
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