"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, UserRound } from "lucide-react";
import {
  leadOwnerInitials,
  leadOwnerLabel,
  leadOwnerOptions,
  type LeadOwnerOption,
} from "@/components/leads/leads-workbench-helpers";

const MENU_WIDTH = 240;
const MENU_MAX_HEIGHT = 280;

type Variant = "compact" | "field" | "header" | "meta" | "panel" | "bulk";

function menuCoords(
  rect: DOMRect,
  viewport: { width: number; height: number }
) {
  const spaceBelow = viewport.height - rect.bottom;
  const openUp = spaceBelow < MENU_MAX_HEIGHT && rect.top > MENU_MAX_HEIGHT;
  const top = openUp
    ? Math.max(8, rect.top - MENU_MAX_HEIGHT - 6)
    : Math.min(rect.bottom + 6, viewport.height - MENU_MAX_HEIGHT - 8);
  const left = Math.min(
    Math.max(8, rect.left),
    Math.max(8, viewport.width - MENU_WIDTH - 8)
  );
  return { top, left };
}

function OwnerAvatar({
  user,
  size = "sm",
}: {
  user?: LeadOwnerOption | null;
  size?: "sm" | "md";
}) {
  const initials = leadOwnerInitials(user);
  const box = size === "md" ? "h-7 w-7 text-[10px]" : "h-5 w-5 text-[9px]";
  if (!initials) {
    return (
      <span
        className={`inline-flex ${box} shrink-0 items-center justify-center rounded-full bg-dark-secondary/10 text-mid-green`}
        aria-hidden
      >
        <UserRound className={size === "md" ? "h-3.5 w-3.5" : "h-3 w-3"} />
      </span>
    );
  }
  return (
    <span
      className={`inline-flex ${box} shrink-0 items-center justify-center rounded-full bg-mid-green/15 font-semibold text-dark-primary`}
      aria-hidden
    >
      {initials}
    </span>
  );
}

export function LeadOwnerPicker({
  value,
  users,
  current,
  onChange,
  disabled = false,
  ariaLabel,
  placeholder,
  variant = "field",
}: {
  value: string;
  users: readonly LeadOwnerOption[];
  current?: LeadOwnerOption | null;
  onChange: (userId: string | null) => void;
  disabled?: boolean;
  ariaLabel: string;
  placeholder?: string;
  variant?: Variant;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(
    null
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const options = useMemo(
    () => leadOwnerOptions(users, current),
    [users, current]
  );
  const selected =
    options.find((user) => user.id === value) ||
    (current?.id === value ? current : null);
  const showPlaceholder = Boolean(placeholder) && !value;
  const triggerLabel = showPlaceholder
    ? placeholder
    : leadOwnerLabel(selected);
  const searchable = options.length > 6;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((user) =>
      `${user.name} ${user.email}`.toLowerCase().includes(q)
    );
  }, [options, query]);

  function updateMenuPos() {
    const el = buttonRef.current;
    if (!el) return;
    setMenuPos(
      menuCoords(el.getBoundingClientRect(), {
        width: window.innerWidth,
        height: window.innerHeight,
      })
    );
  }

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPos();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      closeMenu();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") closeMenu();
    }
    function onReposition() {
      updateMenuPos();
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    const focusTimer = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  function closeMenu() {
    setOpen(false);
    setQuery("");
  }

  function pick(nextId: string | null) {
    closeMenu();
    if ((nextId || "") === (value || "") && !placeholder) return;
    onChange(nextId);
  }

  const triggerClass =
    variant === "compact"
      ? "h-7 w-full min-w-0 rounded-lg bg-dark-secondary/8 px-1.5 text-[10px] font-medium"
      : variant === "header"
        ? "h-7 max-w-[12rem] rounded-full bg-dark-secondary/8 px-2 text-xs font-medium"
        : variant === "meta"
          ? "h-8 w-full min-w-0 rounded-lg px-0 text-base font-semibold"
          : variant === "panel"
            ? "mt-1 h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm font-medium"
            : variant === "bulk"
              ? "h-8 min-w-[11rem] rounded-full bg-dark-secondary/[0.05] px-2.5 text-xs font-medium"
              : "mt-1 h-11 w-full border-b border-dark-primary/15 bg-transparent px-0 text-base font-medium";

  const menu =
    open && menuPos && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            className="fixed z-[80] overflow-hidden rounded-xl border border-dark-primary/10 bg-white shadow-[0_16px_40px_rgba(11,43,38,0.2)]"
            style={{
              top: menuPos.top,
              left: menuPos.left,
              width: MENU_WIDTH,
              maxHeight: MENU_MAX_HEIGHT,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {searchable ? (
              <div className="border-b border-dark-primary/8 p-2">
                <label className="relative block">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mid-green/70" />
                  <input
                    ref={searchRef}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search owner"
                    className="h-8 w-full rounded-lg bg-dark-secondary/[0.05] pl-8 pr-2 text-xs text-dark-primary outline-none focus:ring-1 focus:ring-mid-green/30"
                  />
                </label>
              </div>
            ) : null}
            <div className="max-h-[13.5rem] overflow-y-auto py-1">
              <button
                type="button"
                role="option"
                aria-selected={!value}
                className={`flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-dark-secondary/[0.06] ${
                  !value ? "bg-mid-green/8" : ""
                }`}
                onClick={(e) => {
                  e.stopPropagation();
                  pick(null);
                }}
              >
                <OwnerAvatar user={null} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-dark-primary">
                    Unassigned
                  </span>
                  <span className="block truncate text-[11px] text-mid-green">
                    No owner yet
                  </span>
                </span>
                {!value ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-mid-green" />
                ) : (
                  <span className="h-3.5 w-3.5 shrink-0" />
                )}
              </button>
              {filtered.map((user) => {
                const active = user.id === value;
                return (
                  <button
                    key={user.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-dark-secondary/[0.06] ${
                      active ? "bg-mid-green/8" : ""
                    }`}
                    onClick={(e) => {
                      e.stopPropagation();
                      pick(user.id);
                    }}
                  >
                    <OwnerAvatar user={user} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-dark-primary">
                        {leadOwnerLabel(user)}
                      </span>
                      {user.email && user.name?.trim() ? (
                        <span className="block truncate text-[11px] text-mid-green">
                          {user.email}
                        </span>
                      ) : null}
                    </span>
                    {active ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-mid-green" />
                    ) : (
                      <span className="h-3.5 w-3.5 shrink-0" />
                    )}
                  </button>
                );
              })}
              {filtered.length === 0 ? (
                <p className="px-3 py-3 text-xs text-mid-green">No matching owner</p>
              ) : null}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div
      ref={rootRef}
      className={
        variant === "compact" ||
        variant === "field" ||
        variant === "meta" ||
        variant === "panel"
          ? "w-full min-w-0"
          : "inline-flex min-w-0"
      }
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          if (disabled) return;
          setOpen((v) => {
            if (v) {
              setQuery("");
              return false;
            }
            return true;
          });
        }}
        className={`inline-flex items-center gap-1.5 text-left text-dark-primary outline-none transition hover:bg-dark-secondary/12 focus:ring-1 focus:ring-mid-green/40 disabled:opacity-60 ${triggerClass} ${
          showPlaceholder ? "text-mid-green" : ""
        }`}
      >
        <OwnerAvatar user={showPlaceholder ? null : selected} />
        <span className="min-w-0 flex-1 truncate">{triggerLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-mid-green transition ${
            open ? "rotate-180" : ""
          }`}
          strokeWidth={2.2}
          aria-hidden
        />
      </button>
      {menu}
    </div>
  );
}
