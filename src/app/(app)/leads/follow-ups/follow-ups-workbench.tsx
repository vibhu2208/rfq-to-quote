"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LEAD_STAGE_LABELS } from "@/lib/leads/constants";
import { HydrationSafeInstant } from "@/components/leads/client-relative-time";
import { formatFollowUpTypeLabel } from "@/lib/leads/follow-up-type-label";
import { formatFollowUpStatusLabel } from "@/lib/leads/follow-up-status-label";
import {
  filterFollowUpsByScope,
  followUpScopeUrlNeedsNormalize,
  invalidateFollowUpScopeCache,
  parseFollowUpScope,
  replaceFollowUpScopeHistory,
  resolveCachedFollowUpScopeItems,
  type FollowUpScope,
  type FollowUpScopeItemCache,
} from "@/lib/leads/follow-up-scope-cache";
import {
  followUpScopeFetchUsesSilentRevalidate,
  followUpScopeShowsUpdatingLabel,
} from "@/lib/leads/follow-up-scope-fetch";

export type FollowUpScopeCounts = {
  pending: number;
  today: number;
  overdue: number;
  all: number;
};

export type FollowUpRow = {
  id: string;
  type: string;
  status: string;
  dueAt: string;
  title: string;
  notes: string;
  rfq: {
    id: string;
    leadNumber: string;
    customerName: string;
    customerCompany: string;
    leadStage: string;
    priority: string;
  };
  assignedTo: { id: string; name: string; email: string } | null;
};

const SCOPE_PILLS: Array<{
  value: FollowUpScope;
  label: string;
  countKey: keyof FollowUpScopeCounts;
}> = [
  { value: "pending", label: "Pending", countKey: "pending" },
  { value: "today", label: "Today", countKey: "today" },
  { value: "overdue", label: "Overdue", countKey: "overdue" },
  { value: "all", label: "All", countKey: "all" },
];

function serializeFollowUps(rows: FollowUpRow[]): FollowUpRow[] {
  return rows.map((row) => ({
    ...row,
    dueAt:
      typeof row.dueAt === "string"
        ? row.dueAt
        : new Date(row.dueAt).toISOString(),
  }));
}

type Props = {
  initialScope: FollowUpScope;
  initialItems: FollowUpRow[];
  initialCounts: FollowUpScopeCounts;
  cacheKey: string;
};

export function FollowUpsWorkbench({
  initialScope,
  initialItems,
  initialCounts,
  cacheKey,
}: Props) {
  const searchParams = useSearchParams();
  const [items, setItems] = useState<FollowUpRow[]>(() =>
    filterFollowUpsByScope(initialItems, initialScope)
  );
  const [scope, setScope] = useState<FollowUpScope>(initialScope);
  const [counts, setCounts] = useState<FollowUpScopeCounts | null>(initialCounts);
  const [scopeFetching, setScopeFetching] = useState(false);
  const [initialLoad, setInitialLoad] = useState(initialItems.length === 0);

  const scopeCacheRef = useRef<FollowUpScopeItemCache<FollowUpRow>>({
    [initialScope]: filterFollowUpsByScope(initialItems, initialScope),
  });
  const cacheKeyRef = useRef(cacheKey);
  const hasCountsRef = useRef(true);
  const fetchGenRef = useRef(0);

  useEffect(() => {
    if (cacheKeyRef.current === cacheKey) return;
    invalidateFollowUpScopeCache(scopeCacheRef.current);
    cacheKeyRef.current = cacheKey;
    hasCountsRef.current = false;
  }, [cacheKey]);

  const applyScope = useCallback(
    (nextScope: FollowUpScope, cached: FollowUpRow[] | null) => {
      if (cached) {
        setItems(cached);
        setScopeFetching(false);
        setInitialLoad(false);
        return true;
      }
      return false;
    },
    []
  );

  const fetchScope = useCallback(
    async (
      targetScope: FollowUpScope,
      opts?: { signal?: AbortSignal; includeCounts?: boolean; silent?: boolean }
    ) => {
      const includeCounts = opts?.includeCounts ?? !hasCountsRef.current;
      const silent = Boolean(opts?.silent);
      const gen = ++fetchGenRef.current;
      if (!silent) setScopeFetching(true);

      try {
        const countsParam = includeCounts ? "" : "&counts=0";
        const res = await fetch(
          `/api/leads/follow-ups?scope=${encodeURIComponent(targetScope)}${countsParam}`,
          { signal: opts?.signal }
        );
        const data = await res.json();
        if (gen !== fetchGenRef.current || opts?.signal?.aborted) return;

        const rows = filterFollowUpsByScope(
          serializeFollowUps(Array.isArray(data.items) ? data.items : []),
          targetScope
        );
        if (targetScope === "all") {
          scopeCacheRef.current.all = rows;
          scopeCacheRef.current.pending = undefined;
          scopeCacheRef.current.today = undefined;
          scopeCacheRef.current.overdue = undefined;
        } else {
          scopeCacheRef.current[targetScope] = rows;
        }

        setItems(rows);
        if (data.counts && typeof data.counts === "object") {
          setCounts(data.counts as FollowUpScopeCounts);
          hasCountsRef.current = true;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        throw err;
      } finally {
        if (
          gen === fetchGenRef.current &&
          !opts?.signal?.aborted &&
          !silent
        ) {
          setScopeFetching(false);
          setInitialLoad(false);
        } else if (gen === fetchGenRef.current && !opts?.signal?.aborted) {
          setInitialLoad(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const parsed = parseFollowUpScope(scope);
    const cached = resolveCachedFollowUpScopeItems(
      scopeCacheRef.current,
      parsed
    );
    const silent = followUpScopeFetchUsesSilentRevalidate(
      scopeCacheRef.current,
      parsed
    );
    if (applyScope(parsed, cached)) {
      const ac = new AbortController();
      void fetchScope(parsed, {
        signal: ac.signal,
        includeCounts: !hasCountsRef.current,
        silent,
      });
      return () => ac.abort();
    }

    const ac = new AbortController();
    void fetchScope(parsed, {
      signal: ac.signal,
      includeCounts: !hasCountsRef.current,
    });
    return () => ac.abort();
  }, [scope, applyScope, fetchScope]);

  const selectScope = useCallback((value: FollowUpScope) => {
    const cached = resolveCachedFollowUpScopeItems(
      scopeCacheRef.current,
      value
    );
    if (cached) {
      setItems(cached);
      setScopeFetching(false);
      setInitialLoad(false);
    } else {
      setScopeFetching(true);
      if (value === "all" && !scopeCacheRef.current.all) {
        setItems([]);
        setInitialLoad(true);
      }
    }
    setScope(value);
    replaceFollowUpScopeHistory(value);
  }, []);

  useEffect(() => {
    const rawScope = searchParams.get("scope");
    const normalized = parseFollowUpScope(rawScope);
    setScope((prev) => (prev === normalized ? prev : normalized));
    if (followUpScopeUrlNeedsNormalize(rawScope)) {
      replaceFollowUpScopeHistory(normalized);
    }
  }, [searchParams]);

  async function complete(id: string) {
    const leadId = items.find((i) => i.id === id)?.rfq.id;
    if (!leadId) return;
    await fetch(`/api/leads/${leadId}/follow-ups`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ followUpId: id }),
    });
    invalidateFollowUpScopeCache(scopeCacheRef.current);
    hasCountsRef.current = false;
    await fetchScope(scope, { includeCounts: true });
  }

  const showFullTableLoading = initialLoad && items.length === 0;
  const visibleItems = useMemo(
    () => filterFollowUpsByScope(items, scope),
    [items, scope]
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-dark-primary">
            Follow-ups & Activities
          </h1>
          <p className="text-sm text-mid-green">
            Today&apos;s pending work and overdue reminders
            {followUpScopeShowsUpdatingLabel(scopeFetching, items.length) &&
            !showFullTableLoading ? (
              <span className="ml-2 text-xs text-mid-green/80">Updating…</span>
            ) : null}
          </p>
        </div>
        <div className="flex gap-1 rounded-full bg-dark-secondary/[0.05] p-1">
          {SCOPE_PILLS.map(({ value, label, countKey }) => {
            const count = counts?.[countKey];
            return (
              <button
                key={value}
                type="button"
                onClick={() => selectScope(value)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  scope === value
                    ? "bg-dark-primary text-background"
                    : "text-dark-primary"
                }`}
              >
                {label}
                {typeof count === "number" ? ` (${count})` : ""}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={`overflow-hidden rounded-xl border border-dark-primary/8 bg-white ${
          followUpScopeShowsUpdatingLabel(scopeFetching, items.length)
            ? "opacity-60"
            : ""
        }`}
        aria-busy={scopeFetching || undefined}
      >
        <table className="min-w-full text-sm">
          <thead className="bg-dark-secondary/[0.04] text-xs uppercase text-mid-green">
            <tr>
              <th className="px-3 py-2 text-left">Due</th>
              <th className="px-3 py-2 text-left">Lead</th>
              <th className="px-3 py-2 text-left">Type</th>
              <th className="px-3 py-2 text-left">Title</th>
              <th className="px-3 py-2 text-left">Assignee</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {showFullTableLoading ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-mid-green">
                  Loading…
                </td>
              </tr>
            ) : visibleItems.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-mid-green">
                  No follow-ups in this view.
                </td>
              </tr>
            ) : (
              visibleItems.map((item) => (
                <tr key={item.id} className="border-t border-dark-primary/5">
                  <td className="px-3 py-2 whitespace-nowrap">
                    <HydrationSafeInstant value={item.dueAt} />
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      href={`/leads/${item.rfq.id}`}
                      className="font-medium hover:underline"
                    >
                      {item.rfq.leadNumber}
                    </Link>
                    <div className="text-xs text-mid-green">
                      {item.rfq.customerCompany || item.rfq.customerName}
                      {" · "}
                      {LEAD_STAGE_LABELS[
                        item.rfq.leadStage as keyof typeof LEAD_STAGE_LABELS
                      ] || item.rfq.leadStage}
                    </div>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className="inline-flex rounded-full bg-dark-secondary/[0.08] px-2 py-0.5 text-xs font-medium text-dark-primary">
                      {formatFollowUpTypeLabel(item.type)}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    {item.title || item.notes || "—"}
                  </td>
                  <td className="px-3 py-2">
                    {item.assignedTo?.name || "—"}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        item.status === "OVERDUE"
                          ? "bg-rose-100 text-rose-800"
                          : item.status === "PENDING"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-dark-secondary/[0.08] text-dark-primary"
                      }`}
                    >
                      {formatFollowUpStatusLabel(item.status)}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    {item.status === "PENDING" || item.status === "OVERDUE" ? (
                      <button
                        type="button"
                        onClick={() => void complete(item.id)}
                        className="text-xs text-mid-green hover:underline"
                      >
                        Complete
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}