"use client";

import { useEffect, useId, useState } from "react";
import { X } from "lucide-react";
import {
  dialogBackdropDismissProps,
  useDismissOnEscape,
} from "@/lib/dialog-dismiss";

export type InvoiceCancelModalProps = {
  open: boolean;
  invoiceNumber: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
};

export function invoiceCancelReasonTrimmed(reason: string): string {
  return reason.trim();
}

export function invoiceCancelConfirmEnabled(reason: string): boolean {
  return invoiceCancelReasonTrimmed(reason).length > 0;
}

export function InvoiceCancelModal({
  open,
  invoiceNumber,
  busy = false,
  onClose,
  onConfirm,
}: InvoiceCancelModalProps) {
  const [reason, setReason] = useState("");
  const titleId = useId();
  const descriptionId = useId();

  useDismissOnEscape(open && !busy, onClose);

  useEffect(() => {
    if (!open) setReason("");
  }, [open]);

  if (!open) return null;

  const confirm = () => {
    const trimmed = invoiceCancelReasonTrimmed(reason);
    if (!trimmed || busy) return;
    onConfirm(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-primary/45 p-4 backdrop-blur-[2px]"
      {...dialogBackdropDismissProps(busy ? () => {} : onClose)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-light-green/25 bg-background shadow-[0_24px_64px_rgba(11,43,38,0.22)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-light-green/20 bg-white/70 px-5 py-3.5">
          <h2 id={titleId} className="text-base font-semibold text-dark-primary">
            Cancel invoice {invoiceNumber}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl p-1.5 text-mid-green transition hover:bg-light-green/20 disabled:opacity-50"
            aria-label="Close"
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>
        <div className="space-y-4 p-5">
          <p id={descriptionId} className="text-sm text-mid-green">
            Cancelling marks this invoice as cancelled in QuoteFlow. It will no
            longer count toward open balances, and you should not issue an
            e-invoice or record new payments against it.
          </p>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium text-dark-primary">
              Cancellation reason
            </span>
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              disabled={busy}
              className="w-full resize-y rounded-xl border border-light-green/35 bg-white px-3 py-2 text-sm text-dark-primary outline-none transition focus:border-mid-green focus:ring-2 focus:ring-mid-green/15 disabled:opacity-60"
              placeholder="Why is this invoice being cancelled?"
            />
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-xl border border-dark-primary/20 px-3.5 py-2 text-sm font-medium text-dark-primary hover:bg-dark-primary/5 disabled:opacity-50"
            >
              Keep invoice
            </button>
            <button
              type="button"
              onClick={confirm}
              disabled={busy || !invoiceCancelConfirmEnabled(reason)}
              className="rounded-xl bg-dark-primary px-3.5 py-2 text-sm font-medium text-background hover:bg-dark-secondary disabled:opacity-50"
            >
              {busy ? "Cancelling…" : "Cancel invoice"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}