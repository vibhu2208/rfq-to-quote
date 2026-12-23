"use client";

import { useEffect, useRef, useState } from "react";
import { AppPageSkeleton } from "@/components/page-skeleton";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import type { DashboardPageData } from "@/lib/dashboard/types";
import {
  parseDashboardPageDataJson,
  type DashboardPageDataJson,
} from "@/lib/dashboard/json";
import {
  readDashboardClientCache,
  writeDashboardClientCache,
} from "@/lib/dashboard/client-cache";
import {
  dashboardFetchUsesSilentRevalidate,
  dashboardShowsFullSkeleton,
  dashboardViewIsBusy,
} from "@/lib/dashboard/fetch-ux";

export function DashboardShell() {
  const warmCache = readDashboardClientCache();
  const [data, setData] = useState<DashboardPageData | null>(() =>
    warmCache ? parseDashboardPageDataJson(warmCache) : null
  );
  const [fetching, setFetching] = useState(!warmCache);
  const fetchGenRef = useRef(0);

  useEffect(() => {
    const hasWarm = Boolean(readDashboardClientCache());
    const silent = dashboardFetchUsesSilentRevalidate(hasWarm);
    const gen = ++fetchGenRef.current;
    const ac = new AbortController();

    void (async () => {
      if (!silent) setFetching(true);
      try {
        const res = await fetch("/api/dashboard", {
          cache: "no-store",
          signal: ac.signal,
        });
        if (!res.ok) throw new Error(`dashboard ${res.status}`);
        const json = (await res.json()) as DashboardPageDataJson;
        if (gen !== fetchGenRef.current || ac.signal.aborted) return;
        writeDashboardClientCache(json);
        setData(parseDashboardPageDataJson(json));
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        throw err;
      } finally {
        if (gen === fetchGenRef.current && !ac.signal.aborted) {
          setFetching(false);
        }
      }
    })();

    return () => ac.abort();
  }, []);

  if (dashboardShowsFullSkeleton(fetching, data != null)) {
    return <AppPageSkeleton variant="dashboard" />;
  }

  if (!data) {
    return <AppPageSkeleton variant="dashboard" />;
  }

  return (
    <DashboardView
      data={data}
      busy={dashboardViewIsBusy(fetching, true)}
    />
  );
}