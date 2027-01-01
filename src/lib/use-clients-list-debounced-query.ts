"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { normalizePartySearchQuery } from "@/lib/party-search";

export const CLIENTS_LIST_QUERY_DEBOUNCE_MS = 300;

/** Debounced client list search: input `q` vs committed `debouncedQ` for fetch + URL. */
export function useClientsListDebouncedQuery(initialQ: string) {
  const [q, setQ] = useState(initialQ);
  const [debouncedQ, setDebouncedQ] = useState(() =>
    normalizePartySearchQuery(initialQ)
  );
  const qRef = useRef(q);
  const debouncedQRef = useRef(debouncedQ);
  qRef.current = q;
  debouncedQRef.current = debouncedQ;

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedQ(normalizePartySearchQuery(q));
    }, CLIENTS_LIST_QUERY_DEBOUNCE_MS);
    return () => window.clearTimeout(timeout);
  }, [q]);

  const applyFromUrl = useCallback((nextQ: string) => {
    setQ(nextQ);
    const normalized = normalizePartySearchQuery(nextQ);
    setDebouncedQ(normalized);
    debouncedQRef.current = normalized;
  }, []);

  const isDebounceActive = useCallback(
    () => normalizePartySearchQuery(qRef.current) !== debouncedQRef.current,
    []
  );

  return {
    q,
    debouncedQ,
    setQ,
    applyFromUrl,
    isDebounceActive,
    debouncedQRef,
    qRef,
  };
}