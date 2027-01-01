"use client";

import { useCallback, useEffect, useRef } from "react";
import { replaceQuoteListUrl } from "@/lib/quote-list";

export const QUOTE_LIST_PREVIEW_PARAM = "preview";

export function quoteListPreviewUrlWithQuote(pathWithQuery: string, quoteId: string): string {
  const url = new URL(pathWithQuery, "http://local");
  url.searchParams.set(QUOTE_LIST_PREVIEW_PARAM, quoteId);
  const q = url.searchParams.toString();
  return `${url.pathname}${q ? `?${q}` : ""}`;
}

export function quoteListPreviewUrlWithoutQuote(pathWithQuery: string): string {
  const url = new URL(pathWithQuery, "http://local");
  url.searchParams.delete(QUOTE_LIST_PREVIEW_PARAM);
  const q = url.searchParams.toString();
  return `${url.pathname}${q ? `?${q}` : ""}`;
}

export function parseQuoteListPreviewId(pathWithQuery: string): string | null {
  const raw = pathWithQuery.includes("?")
    ? pathWithQuery.slice(pathWithQuery.indexOf("?") + 1)
    : pathWithQuery;
  const id = new URLSearchParams(raw).get(QUOTE_LIST_PREVIEW_PARAM);
  const trimmed = (id ?? "").trim();
  return trimmed || null;
}

export function currentQuoteListLocation(): string {
  if (typeof window === "undefined") return "/quotes";
  return window.location.pathname + window.location.search;
}

/** Remove `preview` from the URL (history + replaceState helper). */
export function closeQuoteListPreviewLocation(pathWithQuery: string = currentQuoteListLocation()): string {
  return quoteListPreviewUrlWithoutQuote(pathWithQuery);
}

/**
 * List-row PDF preview URL sync: read `?preview=` from the location bar,
 * push on open, replace on close; Back via popstate.
 */
export function useQuoteListPreviewUrl(
  onPreviewIdChange: (id: string | null) => void
): {
  openPreview: (quoteId: string) => void;
  closePreview: () => void;
} {
  const pushedRef = useRef(false);
  const closingRef = useRef(false);

  const syncFromLocation = useCallback(() => {
    if (closingRef.current) return;
    onPreviewIdChange(parseQuoteListPreviewId(currentQuoteListLocation()));
  }, [onPreviewIdChange]);

  useEffect(() => {
    syncFromLocation();
    const onPop = () => {
      closingRef.current = false;
      pushedRef.current = false;
      syncFromLocation();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [syncFromLocation]);

  const closePreview = useCallback(() => {
    closingRef.current = true;
    pushedRef.current = false;
    const href = currentQuoteListLocation();
    const cleaned = closeQuoteListPreviewLocation(href);
    if (cleaned !== href) {
      window.history.replaceState(window.history.state, "", cleaned);
      replaceQuoteListUrl(cleaned);
    }
    onPreviewIdChange(null);
  }, [onPreviewIdChange]);

  const openPreview = useCallback(
    (quoteId: string) => {
      closingRef.current = false;
      const href = currentQuoteListLocation();
      const without = closeQuoteListPreviewLocation(href);
      const next = quoteListPreviewUrlWithQuote(without, quoteId);
      if (next !== href) {
        window.history.pushState({ quoteListPreview: quoteId }, "", next);
        replaceQuoteListUrl(next);
        pushedRef.current = true;
      }
      onPreviewIdChange(quoteId);
    },
    [onPreviewIdChange]
  );

  return { openPreview, closePreview };
}

/** @deprecated Prefer list-level useQuoteListPreviewUrl */
export function useQuoteListPreviewHistory(
  open: boolean,
  quoteId: string,
  onClose: () => void
): { dismiss: () => void } {
  const dismiss = useCallback(() => {
    const cleaned = closeQuoteListPreviewLocation();
    replaceQuoteListUrl(cleaned);
    window.history.replaceState(window.history.state, "", cleaned);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const href = currentQuoteListLocation();
    const next = quoteListPreviewUrlWithQuote(href, quoteId);
    if (next !== href) {
      window.history.replaceState(window.history.state, "", next);
      replaceQuoteListUrl(next);
    }
    const onPop = () => onClose();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open, quoteId, onClose]);

  return { dismiss };
}