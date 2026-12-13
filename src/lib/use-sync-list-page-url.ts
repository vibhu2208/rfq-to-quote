import { useEffect } from "react";
import { clampOneBasedListPage } from "@/lib/products-list-url";

/** Replace `?page=` when the URL page is out of range for the loaded total. */
export function useSyncOneBasedListPageUrl(input: {
  pageFromUrl: number;
  total: number;
  pageSize: number;
  pending: boolean;
  replacePage: (page: number) => void;
}): void {
  const { pageFromUrl, total, pageSize, pending, replacePage } = input;
  useEffect(() => {
    if (pending) return;
    const clamped = clampOneBasedListPage(pageFromUrl, total, pageSize);
    if (clamped !== pageFromUrl) replacePage(clamped);
  }, [pageFromUrl, total, pageSize, pending, replacePage]);
}