"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { groupMasterData } from "@/lib/master-data";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";

/** Panel width cap in rem (`w-[min(100%,48rem)]` on the dialog). */
export const MASTER_DETAIL_PANEL_MAX_REM = 48;

/** Horizontal bounds of the centered panel at a given viewport (matches `px-4` on the overlay). */
export function masterDetailPanelHorizontalBounds(
  viewportWidthPx: number,
  overlayPaddingX = 16
): { left: number; right: number; width: number } {
  const maxPanelPx = MASTER_DETAIL_PANEL_MAX_REM * 16;
  const innerWidth = Math.max(0, viewportWidthPx - overlayPaddingX * 2);
  const width = Math.min(innerWidth, maxPanelPx);
  const left = (viewportWidthPx - width) / 2;
  return { left, right: left + width, width };
}

export function masterDetailEscapeShouldClose(
  key: string,
  options?: { defaultPrevented?: boolean }
) {
  if (options?.defaultPrevented) return false;
  return key === "Escape";
}

/** Clears a stale Radix `react-remove-scroll` / DismissableLayer body lock after close. */
export function masterDetailReleasePointerEventsLock(doc: Document = document) {
  if (doc.body.style.pointerEvents === "none") {
    doc.body.style.pointerEvents = "";
  }
}

/** Let Esc close nested Radix selects/popovers before dismissing the panel. */
export function masterDetailEscapeBlockedByNestedLayer(root: ParentNode | null): boolean {
  if (!root) return false;
  return !!root.querySelector(
    '[data-radix-select-content][data-state="open"], [data-radix-popover-content][data-state="open"]'
  );
}

export function MasterDetailDialog({
  title,
  subtitle,
  badge,
  loading,
  kind,
  data,
  actions,
  children,
  open,
  onClose,
}: {
  title: string;
  subtitle?: string;
  badge?: string | null;
  loading?: boolean;
  kind: "client" | "product";
  data: unknown;
  actions?: ReactNode;
  children?: ReactNode;
  open: boolean;
  onClose: () => void;
}) {
  const [showEmpty, setShowEmpty] = useState(false);
  const visible = groupMasterData(data, kind, showEmpty);
  const contentRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const requestClose = () => {
    onCloseRef.current();
  };

  useEffect(() => {
    if (!open) {
      setShowEmpty(false);
      masterDetailReleasePointerEventsLock();
      return;
    }
    const closeFromEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (masterDetailEscapeBlockedByNestedLayer(contentRef.current)) return;
      event.preventDefault();
      event.stopPropagation();
      requestClose();
    };
    document.addEventListener("keydown", closeFromEscape, true);
    return () => document.removeEventListener("keydown", closeFromEscape, true);
  }, [open]);

  const closeFromEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    if (masterDetailEscapeBlockedByNestedLayer(contentRef.current)) return;
    event.preventDefault();
    event.stopPropagation();
    requestClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      {open ? (
        <DialogPortal>
        <DialogOverlay
          data-testid="master-detail-overlay"
          onPointerDown={(event) => {
            if (contentRef.current?.contains(event.target as Node)) return;
            requestClose();
          }}
        />
        <DialogContent
          ref={contentRef}
          aria-describedby={undefined}
          onEscapeKeyDown={closeFromEscape}
        >
          <div className="flex items-start justify-between gap-3 border-b border-light-green/20 px-6 py-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="truncate text-lg font-semibold">{title}</DialogTitle>
                {badge ? (
                  <span className="rounded bg-mid-green/20 px-2 py-0.5 text-xs font-medium text-mid-green">
                    {badge}
                  </span>
                ) : null}
              </div>
              {subtitle ? <p className="mt-1 text-sm text-mid-green">{subtitle}</p> : null}
            </div>
            <DialogClose
              type="button"
              className="shrink-0 p-1 text-mid-green"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </DialogClose>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
            {children}
            {loading ? (
              <p className="mb-3 text-xs text-mid-green">Loading full master record…</p>
            ) : null}
            {visible.length === 0 && !loading ? (
              <p className="py-8 text-center text-sm text-mid-green">No master fields on this record.</p>
            ) : (
              <div className="space-y-5">
                {visible.map((group) => (
                  <section key={group.title}>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-mid-green">
                      {group.title}
                    </h3>
                    <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                      {group.fields.map((field) => (
                        <div key={field.key} className="rounded-lg bg-white/50 px-3 py-2">
                          <dt className="text-[11px] uppercase tracking-wide text-mid-green">
                            {field.label}
                          </dt>
                          <dd className="mt-0.5 break-words text-sm">{field.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-light-green/20 px-6 py-3">
            <label className="inline-flex items-center gap-2 text-xs text-mid-green">
              <input
                type="checkbox"
                checked={showEmpty}
                onChange={(e) => setShowEmpty(e.target.checked)}
              />
              Show empty fields
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {actions}
              <DialogClose
                type="button"
                className="rounded-lg px-3 py-1.5 text-sm text-mid-green hover:bg-light-green/20"
              >
                Close
              </DialogClose>
            </div>
          </div>
        </DialogContent>
        </DialogPortal>
      ) : null}
    </Dialog>
  );
}