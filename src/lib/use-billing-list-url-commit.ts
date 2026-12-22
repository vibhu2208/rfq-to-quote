"use client";

import { startTransition, useCallback, useEffect, useRef } from "react";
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
  const searchStringRef = useRef(searchString);
  searchStringRef.current = searchString;
  const queryRef = useRef(query);
  const statusFilterRef = useRef(statusFilter);
  queryRef.current = query;
  statusFilterRef.current = statusFilter;

  const replaceListUrl = useCallback(
    (next: { q?: string; status?: BillingListStatusFilter }) => {
      const params = mergeBillingListUrlParams(
        new URLSearchParams(searchStringRef.current),
        {
          q: next.q !== undefined ? next.q : queryRef.current,
          status:
            next.status !== undefined ? next.status : statusFilterRef.current,
        }
      );
      noteListUrlWrite(params);
      startTransition(() => {
        router.replace(billingListUrlPath(pathname, params), { scroll: false });
      });
    },
    [noteListUrlWrite, pathname, router]
  );

  useEffect(() => {
    if (listUrlEchoGuard?.() === "apply_external") return;
    const params = mergeBillingListUrlParams(
      new URLSearchParams(searchStringRef.current),
      {
        q: queryRef.current,
        status: statusFilterRef.current,
      }
    );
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