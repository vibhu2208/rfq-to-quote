"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { MessageSquareText, X } from "lucide-react";
import { MAX_QUOTE_REMARKS_LENGTH } from "@/lib/quote-remarks";

/** Editor header button that opens the team-only remarks popup. */
export function QuoteRemarksButton({
  quoteId,
  initialValue,
}: {
  quoteId: string;
  initialValue: string;
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(initialValue);
  const [draft, setDraft] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/quotes/${quoteId}/remarks`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ remarks: draft }),
      });
      if (!res.ok) throw new Error("Save failed");
      setSaved(draft);
      setOpen(false);
    } catch {
      setError("Remarks were not saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDraft(saved);
          setError("");
        }
        setOpen(next);
      }}
    >
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-light-green/35 bg-white px-2.5 text-sm font-medium text-mid-green hover:bg-light-green/15"
        >
          <MessageSquareText className="h-3.5 w-3.5" strokeWidth={1.5} />
          Remarks
          {saved.trim() ? (
            <span className="h-2 w-2 rounded-full bg-mid-green" aria-label="has remarks" />
          ) : null}
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-dark-primary/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl bg-background p-5 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-lg font-semibold">Remarks</Dialog.Title>
              <Dialog.Description className="text-sm text-mid-green">
                Only your team sees this.
              </Dialog.Description>
            </div>
            <Dialog.Close
              className="rounded-lg p-1 hover:bg-light-green/20"
              aria-label="Close"
            >
              <X className="h-5 w-5 text-mid-green" />
            </Dialog.Close>
          </div>
          <textarea
            value={draft}
            rows={5}
            maxLength={MAX_QUOTE_REMARKS_LENGTH}
            aria-label="Remarks"
            placeholder="Add remarks"
            onChange={(e) => setDraft(e.target.value)}
            className="mt-3 block w-full resize-y rounded-md border border-light-green/35 bg-white px-2 py-1.5 text-sm outline-none focus:border-mid-green"
          />
          {error ? (
            <p className="mt-2 text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}
          <div className="mt-4 flex justify-end gap-2">
            <Dialog.Close className="rounded-md border border-light-green/40 px-3 py-1.5 text-sm text-mid-green hover:bg-light-green/15">
              Cancel
            </Dialog.Close>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="rounded-md bg-mid-green px-3 py-1.5 text-sm font-medium text-background hover:bg-dark-secondary disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
