"use client";

import { useEffect, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import {
  dialogBackdropDismissProps,
  modalShellTitleId,
  useDismissOnEscape,
} from "@/lib/dialog-dismiss";

export const modalPrimaryButtonClass =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-dark-secondary px-4 font-medium text-background hover:bg-dark-primary disabled:cursor-not-allowed disabled:opacity-50";

export const modalSecondaryButtonClass =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-dark-primary/12 bg-white px-4 font-medium text-dark-primary hover:bg-dark-secondary/[0.04] disabled:opacity-50";

export const modalFieldClass =
  "h-9 w-full rounded-lg border border-dark-primary/10 bg-white px-3 text-[13px] text-dark-primary outline-none placeholder:text-dark-primary/35 focus:border-mid-green/50 focus:ring-1 focus:ring-mid-green/20";

export function TelemarketingModal({
  title,
  description,
  steps,
  currentStep = 0,
  children,
  footer,
  footerNote,
  onClose,
  dismissDisabled = false,
  variant = "page",
  size = "md",
}: {
  title: string;
  description?: ReactNode;
  steps?: string[];
  currentStep?: number;
  children: ReactNode;
  footer?: ReactNode;
  footerNote?: ReactNode;
  onClose: () => void;
  dismissDisabled?: boolean;
  /** "inset" renders inside a positioned parent (e.g. the contact drawer) and stops Escape from reaching it. */
  variant?: "page" | "inset";
  size?: "md" | "lg";
}) {
  const titleId = modalShellTitleId(title);
  const dismiss = dismissDisabled ? () => {} : onClose;
  useDismissOnEscape(variant === "page" && !dismissDisabled, onClose);

  useEffect(() => {
    if (variant !== "inset") return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      if (!dismissDisabled) onClose();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [variant, dismissDisabled, onClose]);

  return (
    <div
      className={`${variant === "page" ? "fixed z-[60]" : "absolute z-10"} inset-0 flex items-end justify-center bg-dark-primary/40 sm:items-center sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      {...dialogBackdropDismissProps(dismiss)}
    >
      <div
        className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-background shadow-xl sm:rounded-2xl ${
          size === "lg" ? "sm:max-w-2xl" : "sm:max-w-md"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 border-b border-dark-primary/8 px-5 pb-3 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id={titleId} className="text-[17px] font-semibold tracking-tight text-dark-primary">
                {title}
              </h2>
              {description ? <div className="mt-0.5 text-[13px] text-mid-green">{description}</div> : null}
            </div>
            <button
              type="button"
              onClick={dismiss}
              disabled={dismissDisabled}
              aria-label="Close"
              className="rounded-lg p-1.5 text-mid-green hover:bg-dark-secondary/8 hover:text-dark-primary disabled:opacity-40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {steps && steps.length > 1 ? (
            <ol className="mt-3 flex items-center gap-2 text-[12px]" aria-label="Progress">
              {steps.map((step, i) => {
                const done = i < currentStep;
                const current = i === currentStep;
                return (
                  <li
                    key={step}
                    className={`flex min-w-0 items-center gap-2 ${i < steps.length - 1 ? "flex-1" : ""}`}
                    aria-current={current ? "step" : undefined}
                  >
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                        done || current
                          ? "bg-dark-secondary text-background"
                          : "bg-dark-primary/8 text-dark-primary/50"
                      }`}
                    >
                      {done ? <Check className="h-3 w-3" /> : i + 1}
                    </span>
                    <span
                      className={
                        current
                          ? "shrink-0 font-semibold text-dark-primary"
                          : "hidden truncate text-mid-green sm:inline"
                      }
                    >
                      {step}
                    </span>
                    {i < steps.length - 1 ? (
                      <span className="h-px min-w-3 flex-1 bg-dark-primary/10" aria-hidden />
                    ) : null}
                  </li>
                );
              })}
            </ol>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <div className="shrink-0 border-t border-dark-primary/8 bg-background px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-sm">
            <div className="flex items-center justify-end gap-2">{footer}</div>
            {footerNote ? <div className="mt-1.5 text-right text-xs text-mid-green">{footerNote}</div> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ModalField({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-medium text-mid-green">{label}</span>
      {children}
      {error ? (
        <span className="text-[11px] text-rose-600">{error}</span>
      ) : hint ? (
        <span className="text-[11px] text-mid-green/80">{hint}</span>
      ) : null}
    </label>
  );
}
