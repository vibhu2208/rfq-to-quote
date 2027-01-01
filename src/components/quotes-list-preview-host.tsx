"use client";

import { useEffect, useMemo, useState } from "react";
import { QuotePdfPreviewModal } from "@/components/quote-pdf-preview-modal";
import type { QuotesListRow } from "@/components/quotes-list-table";

export function QuotesListPreviewHost({
  previewId,
  quotes,
  onClose,
}: {
  previewId: string | null;
  quotes: QuotesListRow[];
  onClose: () => void;
}) {
  const row = useMemo(
    () => (previewId ? quotes.find((q) => q.id === previewId) : undefined),
    [previewId, quotes]
  );
  const [fetchedUpdatedAt, setFetchedUpdatedAt] = useState<string | null>(null);

  useEffect(() => {
    if (!previewId) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/quotes/${encodeURIComponent(previewId)}`, {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { updatedAt?: string };
        if (!cancelled && data.updatedAt) setFetchedUpdatedAt(data.updatedAt);
      } catch {
        // keep list row timestamp
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [previewId]);

  if (!previewId) return null;

  return (
    <QuotePdfPreviewModal
      quoteId={previewId}
      quoteNumber={row?.quoteNumber ?? "Quote"}
      quoteName={row?.quoteName}
      quoteUpdatedAt={fetchedUpdatedAt ?? row?.updatedAt}
      open
      onClose={onClose}
    />
  );
}