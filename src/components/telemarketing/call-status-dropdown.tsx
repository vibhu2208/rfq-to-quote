"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import type { TelemarketingCallStatus } from "@prisma/client";
import { STATUS_CLASS, STATUS_DOT_CLASS } from "@/components/telemarketing/status-chip";
import {
  TELEMARKETING_CALL_STATUSES,
  TELEMARKETING_CALL_STATUS_LABELS,
} from "@/lib/telemarketing/constants";
import {
  CALL_STATUS_MENU_HEIGHT,
  CALL_STATUS_MENU_WIDTH,
  callStatusMenuCoords,
} from "@/lib/telemarketing/call-status-menu";

export function CallStatusDropdown({
  status,
  disabled,
  onChange,
  onMoveToLead,
  onBeforeChange,
  fullLabel = false,
  contactLabel,
}: {
  status: TelemarketingCallStatus;
  disabled?: boolean;
  onChange: (next: TelemarketingCallStatus) => void | Promise<void>;
  onMoveToLead?: () => void | Promise<void>;
  onBeforeChange?: (
    next: TelemarketingCallStatus
  ) => boolean | void | Promise<boolean | void>;
  /** Avoid truncating long status labels (e.g. drawer meta strip). */
  fullLabel?: boolean;
  /** Contact name for row-specific accessibility labels (table rows). */
  contactLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(
    null
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  function updateMenuPos() {
    const el = buttonRef.current;
    if (!el) return;
    const next = callStatusMenuCoords(el.getBoundingClientRect(), {
      width: window.innerWidth,
      height: window.innerHeight,
    });
    setMenuPos({ top: next.top, left: next.left });
  }

  useLayoutEffect(() => {
    if (!open) {
      setMenuPos(null);
      return;
    }
    updateMenuPos();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function onReposition() {
      updateMenuPos();
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open]);

  async function pick(next: TelemarketingCallStatus) {
    setOpen(false);
    if (next === status) return;
    if (onBeforeChange) {
      const cont = await onBeforeChange(next);
      if (cont === false) return;
    }
    if (next === "MOVE_TO_LEAD" && onMoveToLead) {
      await onMoveToLead();
      return;
    }
    await onChange(next);
  }

  const menu =
    open && menuPos && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            role="listbox"
            className="fixed z-[55] rounded-lg border border-dark-primary/10 bg-white py-1 shadow-[0_12px_32px_rgba(11,43,38,0.18)]"
            style={{
              top: menuPos.top,
              left: menuPos.left,
              width: CALL_STATUS_MENU_WIDTH,
              maxHeight: CALL_STATUS_MENU_HEIGHT,
            }}
          >
            {TELEMARKETING_CALL_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                role="option"
                aria-selected={s === status}
                className="flex w-full items-center gap-2 whitespace-nowrap px-2.5 py-2 text-left text-xs hover:bg-dark-secondary/[0.06]"
                onClick={(e) => {
                  e.stopPropagation();
                  void pick(s);
                }}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT_CLASS[s]}`}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 text-dark-primary">
                  {TELEMARKETING_CALL_STATUS_LABELS[s]}
                </span>
                {s === status ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-mid-green" aria-hidden />
                ) : (
                  <span className="h-3.5 w-3.5 shrink-0" aria-hidden />
                )}
              </button>
            ))}
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={rootRef} className="relative inline-block max-w-full">
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`inline-flex w-full items-center justify-between gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium leading-snug disabled:opacity-60 ${
          fullLabel ? "min-w-[9.5rem] max-w-full" : "min-w-[10.25rem] max-w-full"
        } ${STATUS_CLASS[status]}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={
          contactLabel
            ? `Call status for ${contactLabel}: ${TELEMARKETING_CALL_STATUS_LABELS[status]}. Change status`
            : `Call status: ${TELEMARKETING_CALL_STATUS_LABELS[status]}. Change status`
        }
      >
        <span className={`min-w-0 ${fullLabel ? "whitespace-normal" : "whitespace-nowrap"}`}>
          {TELEMARKETING_CALL_STATUS_LABELS[status]}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 opacity-70 transition ${open ? "rotate-180" : ""}`}
          strokeWidth={2.2}
          aria-hidden
        />
      </button>
      {menu}
    </div>
  );
}
