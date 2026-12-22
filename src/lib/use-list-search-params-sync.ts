"use client";

import { useCallback, useEffect, useRef, type MutableRefObject } from "react";
import {
  canonicalListSearch,
  resolveListSearchParamsEcho,
  type ListSearchParamsEcho,
} from "@/lib/list-search-params-sync";

export type ListUrlEchoGuardRef = MutableRefObject<
  (() => ListSearchParamsEcho) | null
>;

export type UseListSearchParamsSyncOptions<T> = {
  searchParams: Pick<URLSearchParams, "toString" | "get">;
  parseFromUrl: (params: URLSearchParams) => T;
  applyFromUrl: (parsed: T) => void;
  buildCommittedSearch: () => string;
  isQueryDebounceActive: () => boolean;
  /** Optional ref populated each render for list URL commit hooks (billing, campaigns). */
  listUrlEchoGuardRef?: ListUrlEchoGuardRef;
};

/**
 * Tracks internally written list URLs and reapplies filter state when navigation
 * changes search params outside debounced typing / router.replace.
 */
export function useListSearchParamsSync<T>({
  searchParams,
  parseFromUrl,
  applyFromUrl,
  buildCommittedSearch,
  isQueryDebounceActive,
  listUrlEchoGuardRef,
}: UseListSearchParamsSyncOptions<T>): (params: URLSearchParams | string) => void {
  const incomingSearch = searchParams.toString();
  const searchParamsRef = useRef(searchParams);
  searchParamsRef.current = searchParams;
  const lastWrittenRef = useRef("");
  const pendingWrittenRef = useRef<string | null>(null);
  const awaitingStateCatchUpRef = useRef(false);
  const preExternalCommittedRef = useRef("");
  const seededRef = useRef(false);

  const buildCommittedSearchRef = useRef(buildCommittedSearch);
  const isQueryDebounceActiveRef = useRef(isQueryDebounceActive);
  const parseFromUrlRef = useRef(parseFromUrl);
  const applyFromUrlRef = useRef(applyFromUrl);

  buildCommittedSearchRef.current = buildCommittedSearch;
  isQueryDebounceActiveRef.current = isQueryDebounceActive;
  parseFromUrlRef.current = parseFromUrl;
  applyFromUrlRef.current = applyFromUrl;

  if (listUrlEchoGuardRef) {
    listUrlEchoGuardRef.current = () => {
      const incoming = canonicalListSearch(searchParamsRef.current.toString());
      const committed = canonicalListSearch(buildCommittedSearchRef.current());
      const echo = resolveListSearchParamsEcho({
        incomingSearch: searchParamsRef.current.toString(),
        lastWrittenSearch: lastWrittenRef.current,
        pendingWrittenSearch: pendingWrittenRef.current,
        committedSearch: buildCommittedSearchRef.current(),
        queryDebounceActive: isQueryDebounceActiveRef.current(),
      });
      if (
        awaitingStateCatchUpRef.current &&
        committed === canonicalListSearch(preExternalCommittedRef.current)
      ) {
        return "apply_external";
      }
      if (echo === "apply_external" && committed !== incoming) {
        return "idle";
      }
      return echo;
    };
  }

  const noteListUrlWrite = useCallback((params: URLSearchParams | string) => {
    const canonical = canonicalListSearch(
      typeof params === "string" ? params : params.toString()
    );
    pendingWrittenRef.current = canonical;
  }, []);

  useEffect(() => {
    const incoming = incomingSearch;
    if (!seededRef.current) {
      seededRef.current = true;
      lastWrittenRef.current = canonicalListSearch(incoming);
      pendingWrittenRef.current = null;
      return;
    }

    const echo = resolveListSearchParamsEcho({
      incomingSearch: incoming,
      lastWrittenSearch: lastWrittenRef.current,
      pendingWrittenSearch: pendingWrittenRef.current,
      committedSearch: buildCommittedSearchRef.current(),
      queryDebounceActive: isQueryDebounceActiveRef.current(),
    });

    if (echo === "ack_own") {
      lastWrittenRef.current = canonicalListSearch(incoming);
      pendingWrittenRef.current = null;
      return;
    }

    if (echo === "apply_external") {
      pendingWrittenRef.current = null;
      preExternalCommittedRef.current = canonicalListSearch(
        buildCommittedSearchRef.current()
      );
      awaitingStateCatchUpRef.current = true;
      const parsed = parseFromUrlRef.current(new URLSearchParams(incoming));
      applyFromUrlRef.current(parsed);
      return;
    }

    if (awaitingStateCatchUpRef.current) {
      const committed = canonicalListSearch(buildCommittedSearchRef.current());
      const incomingCanon = canonicalListSearch(incoming);
      if (committed === incomingCanon) {
        awaitingStateCatchUpRef.current = false;
        lastWrittenRef.current = incomingCanon;
      }
    }
  }, [incomingSearch]);

  return noteListUrlWrite;
}