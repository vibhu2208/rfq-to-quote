"use client";

import { useCallback, useEffect, useRef } from "react";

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

/** Push `?preview=<id>` when a list-row preview opens; Back/Escape dismiss via history. */
export function useQuoteListPreviewHistory(
  open: boolean,
  quoteId: string,
  onClose: () => void
): { dismiss: () => void } {
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      pushedRef.current = false;
      return;
    }
    const href = window.location.pathname + window.location.search;
    const next = quoteListPreviewUrlWithQuote(href, quoteId);
    if (next !== href) {
      window.history.pushState({ quoteListPreview: quoteId }, "", next);
      pushedRef.current = true;
    }
    const onPop = () => onClose();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open, quoteId, onClose]);

  const dismiss = useCallback(() => {
    if (pushedRef.current) {
      pushedRef.current = false;
      window.history.back();
      return;
    }
    const cleaned = quoteListPreviewUrlWithoutQuote(
      window.location.pathname + window.location.search
    );
    window.history.replaceState(window.history.state, "", cleaned);
    onClose();
  }, [onClose]);

  return { dismiss };
}