"use client";

import { startTransition, useCallback, useEffect } from "react";
import type { BillingListStatusFilter } from "@/lib/billing-list-filter";
import {
  billingListUrlPath,
  mergeBillingListUrlParams,
} from "@/lib/billing-list-url";
import {
  canonicalListSearch,
  type ListSearchParamsEcho,
} from "@/lib/list-search-params-sync";

type Args = {
  pathname: "/invoices" | "/proformas";
  searchParams: Pick<URLSearchParams, "toString">;
  query: string;
  statusFilter: BillingListStatusFilter;
  noteListUrlWrite: (params: URLSearchParams | string) => void;
  router: {
    replace: (href: string, options?: { scroll?: boolean }) => void;
  };
  /** When top-nav clears `?q` / `?status`, defer pushing stale filter state back into the URL. */
  listUrlEchoGuard?: () => ListSearchParamsEcho;
};

/** Push committed billing list filters into the address bar when they diverge from `?q` / `?status`. */
export function useBillingListUrlCommit({
  pathname,
  searchParams,
  query,
  statusFilter,
  noteListUrlWrite,
  router,
  listUrlEchoGuard,
}: Args) {
  const searchString = searchParams.toString();

  const replaceListUrl = useCallback(
    (next: { q?: string; status?: BillingListStatusFilter }) => {
      const params = mergeBillingListUrlParams(
        new URLSearchParams(searchString),
        {
          q: next.q !== undefined ? next.q : query,
          status: next.status !== undefined ? next.status : statusFilter,
        }
      );
      noteListUrlWrite(params);
      startTransition(() => {
        router.replace(billingListUrlPath(pathname, params), { scroll: false });
      });
    },
    [
      searchString,
      query,
      statusFilter,
      noteListUrlWrite,
      pathname,
      router,
    ]
  );

  useEffect(() => {
    if (listUrlEchoGuard?.() === "apply_external") return;
    const params = mergeBillingListUrlParams(new URLSearchParams(searchString), {
      q: query,
      status: statusFilter,
    });
    const committed = canonicalListSearch(params.toString());
    const incoming = canonicalListSearch(searchString);
    if (committed === incoming) return;
    noteListUrlWrite(params);
    startTransition(() => {
      router.replace(billingListUrlPath(pathname, params), { scroll: false });
    });
  }, [
    statusFilter,
    query,
    searchString,
    noteListUrlWrite,
    pathname,
    router,
    listUrlEchoGuard,
  ]);

  return replaceListUrl;
}