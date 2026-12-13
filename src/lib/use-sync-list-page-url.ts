import { useEffect } from "react";
import {
  clampOneBasedListPage,
  oneBasedListPageParamNeedsNormalize,
} from "@/lib/products-list-url";

export function listPageUrlSyncReady(input: {
  pending: boolean;
  listReady?: boolean;
}): boolean {
  return !input.pending && (input.listReady ?? true);
}

/** When non-null, the URL `page` should be replaced with this 1-based index. */
export function oneBasedListPageUrlClamp(
  pageFromUrl: number,
  total: number,
  pageSize: number
): number | null {
  const clamped = clampOneBasedListPage(pageFromUrl, total, pageSize);
  return clamped !== pageFromUrl ? clamped : null;
}

/** Replace `?page=` when the URL page is out of range for the loaded total. */
export function useSyncOneBasedListPageUrl(input: {
  pageParamRaw: string | null;
  pageFromUrl: number;
  total: number;
  pageSize: number;
  pending: boolean;
  /** When false, skip sync until the first list response has settled (avoids clamping to page 1 while total is still 0). */
  listReady?: boolean;
  replacePage: (page: number) => void;
}): void {
  const {
    pageParamRaw,
    pageFromUrl,
    total,
    pageSize,
    pending,
    replacePage,
  } = input;

  useEffect(() => {
    if (!oneBasedListPageParamNeedsNormalize(pageParamRaw, pageFromUrl)) return;
    replacePage(pageFromUrl);
  }, [pageParamRaw, pageFromUrl, replacePage]);

  useEffect(() => {
    if (!listPageUrlSyncReady({ pending, listReady: input.listReady })) return;
    const clamped = oneBasedListPageUrlClamp(pageFromUrl, total, pageSize);
    if (clamped != null) replacePage(clamped);
  }, [pageFromUrl, total, pageSize, pending, input.listReady, replacePage]);
}