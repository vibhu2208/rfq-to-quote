"use client";

import { useEffect } from "react";
import { clearQuoteUnloadSaveMarker } from "@/lib/quote-unload-save-marker";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function QuoteEditorError({ error, reset: _reset }: Props) {
  useEffect(() => {
    try {
      clearQuoteUnloadSaveMarker();
    } catch {
      // ignore sessionStorage failures
    }
    const report = {
      message: error.message,
      digest: error.digest,
      stack: error.stack,
      url: typeof window !== "undefined" ? window.location.href : undefined,
    };
    console.error("[client-error]", report);
    void fetch("/api/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(report),
    }).catch(() => {
      // ignore network failures
    });
  }, [error]);

  function handleReload() {
    try {
      clearQuoteUnloadSaveMarker();
    } catch {
      // ignore
    }
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-lg font-semibold text-dark-primary">
        This quote editor could not load
      </h1>
      <p className="text-sm text-mid-green">
        Try reloading the page to fetch the latest saved quote from the server.
      </p>
      {process.env.NODE_ENV === "development" ? (
        <p className="max-w-full truncate text-xs text-red-700" title={error.message}>
          {error.message}
        </p>
      ) : null}
      <button
        type="button"
        onClick={handleReload}
        className="rounded-md bg-mid-green px-4 py-2 text-sm font-medium text-white hover:opacity-90"
      >
        Reload
      </button>
    </div>
  );
}