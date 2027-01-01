"use client";

import { CheckCircle2, CircleAlert, X } from "lucide-react";
import {
  dialogBackdropDismissProps,
  useDismissOnEscape,
} from "@/lib/dialog-dismiss";
import {
  isNonWaivableReadinessGap,
  waiveableReadinessGaps,
  type ReadinessGap,
} from "@/lib/quote-readiness";

export type QuoteReadinessModalProps = {
  open: boolean;
  onClose: () => void;
  readyToSend: boolean;
  readinessGaps: ReadinessGap[];
  readinessWaived: boolean;
  onWaivedChange: (waived: boolean) => void;
  onFixGap: (gap: ReadinessGap) => void;
  /** When set, shows a primary action after optional gaps are waived (e.g. PDF export). */
  continueAction?: {
    label: string;
    onContinue: () => void;
  };
};

export function QuoteReadinessModal({
  open,
  onClose,
  readyToSend,
  readinessGaps,
  readinessWaived,
  onWaivedChange,
  onFixGap,
  continueAction,
}: QuoteReadinessModalProps) {
  useDismissOnEscape(open, onClose);

  if (!open) return null;

  const waiveableGaps = waiveableReadinessGaps(readinessGaps);
  const exportAnywayVisible =
    Boolean(continueAction) &&
    waiveableGaps.length > 0 &&
    !readinessGaps.some((gap) => isNonWaivableReadinessGap(gap));

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-dark-primary/40 px-4"
      {...dialogBackdropDismissProps(onClose)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quote-readiness-title"
        className="w-full max-w-md rounded-xl bg-background p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                readyToSend
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-rose-100 text-rose-800"
              }`}
            >
              {readyToSend ? (
                <CheckCircle2 className="h-5 w-5" strokeWidth={2} />
              ) : (
                <CircleAlert className="h-5 w-5" strokeWidth={2} />
              )}
            </div>
            <div>
              <h2
                id="quote-readiness-title"
                className="text-lg font-semibold text-dark-primary"
              >
                {readyToSend ? "Ready to send" : "Not ready to send"}
              </h2>
              <p className="mt-0.5 text-sm text-mid-green">
                {readyToSend
                  ? "Buyer details, prices, and HSN look complete."
                  : "Fix these gaps before PDF or email, or acknowledge optional items below."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-mid-green hover:bg-dark-secondary/8 hover:text-dark-primary"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {readinessGaps.length > 0 ? (
          <>
            <ul className="mt-4 max-h-[50vh] space-y-2 overflow-y-auto">
              {readinessGaps.map((gap) => (
                <li
                  key={gap.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-dark-primary/8 bg-white px-3 py-2.5 text-sm"
                  data-testid={`readiness-gap-${gap.id}`}
                >
                  <span className="min-w-0 flex-1 text-dark-primary">{gap.message}</span>
                  {isNonWaivableReadinessGap(gap) ? (
                    <span
                      className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-900"
                      data-testid="readiness-gap-required-badge"
                    >
                      Required
                    </span>
                  ) : null}
                  <button
                    type="button"
                    className="shrink-0 rounded-md bg-dark-secondary px-2.5 py-1 text-xs font-medium text-background hover:bg-dark-primary"
                    onClick={() => onFixGap(gap)}
                  >
                    Fix
                  </button>
                </li>
              ))}
            </ul>
            {waiveableGaps.length > 0 ? (
              <label className="mt-4 flex items-start gap-2 text-xs text-dark-primary">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={readinessWaived}
                  onChange={(e) => onWaivedChange(e.target.checked)}
                />
                <span>
                  I have reviewed the optional gaps above and want to continue
                  anyway. Items marked <strong>Required</strong> — including
                  buyer company, address, state, invalid validity, and when buyer
                  GSTIN matches the seller — cannot be waived.
                </span>
              </label>
            ) : (
              <p className="mt-4 text-xs text-mid-green" role="status">
                All listed gaps are required. Fix them before sending or
                exporting; they cannot be waived.
              </p>
            )}
          </>
        ) : (
          <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm text-emerald-900">
            All readiness checks passed. You can preview, download PDF, or send.
          </p>
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {!readyToSend && continueAction ? (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-light-green/50 px-4 py-2 text-sm font-medium text-dark-primary hover:bg-light-green/15"
            >
              Close
            </button>
          ) : null}
          {!readyToSend && exportAnywayVisible && continueAction ? (
            <button
              type="button"
              onClick={() => {
                onWaivedChange(true);
                onClose();
                continueAction.onContinue();
              }}
              className="rounded-lg bg-mid-green px-4 py-2 text-sm font-medium text-background hover:bg-dark-secondary"
              data-testid="quote-readiness-download-anyway"
            >
              {continueAction.label}
            </button>
          ) : null}
          {!readyToSend && continueAction && readinessWaived && !exportAnywayVisible ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                continueAction.onContinue();
              }}
              className="rounded-lg bg-mid-green px-4 py-2 text-sm font-medium text-background hover:bg-dark-secondary"
              data-testid="quote-readiness-continue-export"
            >
              {continueAction.label}
            </button>
          ) : null}
          {readyToSend || !continueAction ? (
            <button
              type="button"
              onClick={onClose}
              className={`rounded-lg px-4 py-2 text-sm font-medium text-background ${
                readyToSend
                  ? "bg-emerald-700 hover:bg-emerald-800"
                  : "bg-dark-secondary hover:bg-dark-primary"
              }`}
            >
              {readyToSend ? "Done" : "Close"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** @internal exported for tests */
export function quoteReadinessWaiveKey(gaps: ReadinessGap[]): string {
  return waiveableReadinessGaps(gaps)
    .map((gap) => gap.id)
    .join("|");
}