"use client";

import { startTransition, useEffect } from "react";
import type { ListSearchParamsEcho } from "@/lib/list-search-params-sync";
import {
  LEADS_PAGE_SIZE,
  buildLeadsWorkbenchSearchParams,
  clampLeadsPageIndex,
  leadsAddressBarSearch,
  leadsWorkbenchSearchOutOfSync,
  leadsWorkbenchUrlPageClamp,
  type LeadsWorkbenchUrlState,
} from "@/lib/leads/query";

export function leadsWorkbenchDesiredSearchString(input: {
  addressBarSearch: string;
  state: LeadsWorkbenchUrlState & { debouncedQ: string };
  presetQuery?: Record<string, string>;
  total: number;
  pageClampReady: boolean;
}): string | null {
  const urlPageRaw = new URLSearchParams(input.addressBarSearch).get("page");
  const urlPageClamp = input.pageClampReady
    ? (leadsWorkbenchUrlPageClamp(
        urlPageRaw,
        input.total,
        LEADS_PAGE_SIZE
      ) ?? input.state.page)
    : input.state.page;
  const committed: LeadsWorkbenchUrlState & { debouncedQ: string } = {
    ...input.state,
    q: input.state.debouncedQ,
    page: input.pageClampReady
      ? clampLeadsPageIndex(urlPageClamp, input.total, LEADS_PAGE_SIZE)
      : input.state.page,
  };
  if (
    !leadsWorkbenchSearchOutOfSync(
      input.addressBarSearch,
      committed,
      input.presetQuery
    )
  ) {
    return null;
  }
  return buildLeadsWorkbenchSearchParams(committed, input.presetQuery).toString();
}

type Args = {
  pathname: string;
  searchParams: Pick<URLSearchParams, "toString">;
  presetQuery?: Record<string, string>;
  mountHydrationComplete: boolean;
  pageClampReady: boolean;
  total: number;
  noteListUrlWrite: (params: URLSearchParams | string) => void;
  router: {
    replace: (href: string, options?: { scroll?: boolean }) => void;
  };
  listUrlEchoGuard?: () => ListSearchParamsEcho;
  /** Changes when committed workbench filters (shareable URL) change. */
  committedSearchKey: string;
  committedState: LeadsWorkbenchUrlState & { debouncedQ: string };
};

/** Push committed workbench filters to the address bar when they diverge from the URL. */
export function useLeadsWorkbenchUrlCommit({
  pathname,
  searchParams,
  presetQuery,
  mountHydrationComplete,
  pageClampReady,
  total,
  noteListUrlWrite,
  router,
  listUrlEchoGuard,
  committedSearchKey,
  committedState,
}: Args) {
  const searchString = searchParams.toString();

  useEffect(() => {
    if (!mountHydrationComplete) return;
    if (listUrlEchoGuard?.() === "apply_external") return;
    const desired = leadsWorkbenchDesiredSearchString({
      addressBarSearch: leadsAddressBarSearch(),
      state: committedState,
      presetQuery,
      total,
      pageClampReady,
    });
    if (desired == null) return;
    noteListUrlWrite(desired);
    const href = desired ? `${pathname}?${desired}` : pathname;
    startTransition(() => {
      router.replace(href, { scroll: false });
    });
  }, [
    mountHydrationComplete,
    pageClampReady,
    total,
    searchString,
    pathname,
    presetQuery,
    noteListUrlWrite,
    router,
    listUrlEchoGuard,
    committedSearchKey,
    committedState,
  ]);
}