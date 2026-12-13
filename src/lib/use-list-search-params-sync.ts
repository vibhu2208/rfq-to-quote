"use client";

import { useCallback, useEffect, useRef } from "react";
import {
  canonicalListSearch,
  resolveListSearchParamsEcho,
} from "@/lib/list-search-params-sync";

export type UseListSearchParamsSyncOptions<T> = {
  searchParams: Pick<URLSearchParams, "toString" | "get">;
  parseFromUrl: (params: URLSearchParams) => T;
  applyFromUrl: (parsed: T) => void;
  buildCommittedSearch: () => string;
  isQueryDebounceActive: () => boolean;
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
}: UseListSearchParamsSyncOptions<T>): (params: URLSearchParams | string) => void {
  const incomingSearch = searchParams.toString();
  const lastWrittenRef = useRef("");
  const pendingWrittenRef = useRef<string | null>(null);
  const seededRef = useRef(false);

  const buildCommittedSearchRef = useRef(buildCommittedSearch);
  const isQueryDebounceActiveRef = useRef(isQueryDebounceActive);
  const parseFromUrlRef = useRef(parseFromUrl);
  const applyFromUrlRef = useRef(applyFromUrl);

  buildCommittedSearchRef.current = buildCommittedSearch;
  isQueryDebounceActiveRef.current = isQueryDebounceActive;
  parseFromUrlRef.current = parseFromUrl;
  applyFromUrlRef.current = applyFromUrl;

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
      const parsed = parseFromUrlRef.current(new URLSearchParams(incoming));
      applyFromUrlRef.current(parsed);
      lastWrittenRef.current = canonicalListSearch(incoming);
    }
  }, [incomingSearch]);

  return noteListUrlWrite;
}