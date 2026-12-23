"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MAX_QUOTE_REMARKS_LENGTH } from "@/lib/quote-remarks";

/** Team-only remarks. Saves on blur, separately from the quote autosave. */
export function QuoteRemarksField({
  quoteId,
  initialValue,
  label,
  rows = 1,
  className = "",
}: {
  quoteId: string;
  initialValue: string;
  label: string;
  rows?: number;
  className?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const savedRef = useRef(initialValue);
  // Saves run one after another so an older request cannot overwrite a newer one.
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  function save(next: string) {
    queueRef.current = queueRef.current.then(async () => {
      if (next === savedRef.current) return;
      setStatus("saving");
      try {
        const res = await fetch(`/api/quotes/${quoteId}/remarks`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ remarks: next }),
          keepalive: true,
        });
        if (!res.ok) throw new Error("Save failed");
        savedRef.current = next;
        setStatus("saved");
        router.refresh();
      } catch {
        setStatus("error");
      }
    });
  }

  return (
    <div className={className}>
      <textarea
        value={value}
        rows={rows}
        maxLength={MAX_QUOTE_REMARKS_LENGTH}
        aria-label={label}
        placeholder="Add remarks"
        onChange={(e) => {
          setValue(e.target.value);
          setStatus("idle");
        }}
        onBlur={() => save(value)}
        className="block w-full resize-y rounded-md border border-light-green/35 bg-background px-2 py-1 text-sm outline-none placeholder:text-mid-green/55 focus:border-mid-green"
      />
      {status === "error" ? (
        <p className="mt-0.5 text-[11px] text-red-700" role="alert">
          Not saved.{" "}
          <button type="button" className="underline" onClick={() => save(value)}>
            Retry
          </button>
        </p>
      ) : status !== "idle" ? (
        <p className="mt-0.5 text-[11px] text-mid-green" aria-live="polite">
          {status === "saving" ? "Saving…" : "Saved"}
        </p>
      ) : null}
    </div>
  );
}
