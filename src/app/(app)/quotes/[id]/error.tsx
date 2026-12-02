"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { clearQuoteUnloadSaveMarker } from "@/lib/quote-unload-save-marker";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function QuoteEditorError({ error, reset }: Props) {
  const router = useRouter();

  useEffect(() => {
    try {
      clearQuoteUnloadSaveMarker();
    } catch {
      // ignore sessionStorage failures
    }
  }, []);

  function handleReload() {
    try {
      clearQuoteUnloadSaveMarker();
    } catch {
      // ignore
    }
    reset();
    router.refresh();
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-lg font-semibold text-dark-primary">
        This quote editor could not load
      </h1>
      <p className="text-sm text-mid-green">
        Unsaved recovery data may have been cleared. Try reloading the page.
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