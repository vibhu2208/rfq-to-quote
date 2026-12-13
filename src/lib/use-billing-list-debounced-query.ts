"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export const BILLING_LIST_QUERY_DEBOUNCE_MS = 300;

/** Immediate input value + debounced commit value for billing list `?q=` sync. */
export function useBillingListDebouncedQuery(initialQ: string) {
  const [query, setQuery] = useState(initialQ);
  const [debouncedQuery, setDebouncedQuery] = useState(() => initialQ.trim());
  const queryRef = useRef(query);
  const debouncedQueryRef = useRef(debouncedQuery);
  queryRef.current = query;
  debouncedQueryRef.current = debouncedQuery;

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, BILLING_LIST_QUERY_DEBOUNCE_MS);
    return () => window.clearTimeout(timeout);
  }, [query]);

  const applyQueryFromUrl = useCallback((q: string) => {
    setQuery(q);
    const trimmed = q.trim();
    setDebouncedQuery(trimmed);
    debouncedQueryRef.current = trimmed;
  }, []);

  const clearQuery = useCallback(() => {
    setQuery("");
    setDebouncedQuery("");
    debouncedQueryRef.current = "";
  }, []);

  const isQueryDebounceActive = useCallback(
    () => queryRef.current.trim() !== debouncedQueryRef.current,
    []
  );

  return {
    query,
    debouncedQuery,
    setQuery,
    applyQueryFromUrl,
    clearQuery,
    isQueryDebounceActive,
  };
}