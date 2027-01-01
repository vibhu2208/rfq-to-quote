"use client";

import { useEffect, useRef, useState } from "react";
import { Pencil } from "lucide-react";

export function InlineEditableCell({
  value,
  placeholder,
  display,
  emptyActionLabel,
  fieldLabel,
  onSave,
  monospace,
  fullWidth,
  title,
  className = "",
  requireNonEmptyTrim,
  emptyTrimError = "Contact name cannot be empty",
  emptyDisplay = "action",
}: {
  value: string;
  placeholder?: string;
  display?: string;
  emptyActionLabel?: string;
  /** Accessible name for the edit control, e.g. "Company" or contact name. */
  fieldLabel?: string;
  onSave: (next: string) => Promise<void>;
  monospace?: boolean;
  /** Allow wrapping / no max-width truncate (e.g. company names). */
  fullWidth?: boolean;
  /** Native tooltip for truncated display text. */
  title?: string;
  className?: string;
  /** Reject saves when trimmed value is empty (inline name edits). */
  requireNonEmptyTrim?: boolean;
  emptyTrimError?: string;
  /** "dash" shows a muted dash that reveals the add action on row hover/focus. */
  emptyDisplay?: "action" | "dash";
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState("");
  const [hover, setHover] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelingRef = useRef(false);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  async function commit() {
    if (draft.trim() === value.trim()) {
      setEditing(false);
      setError("");
      return;
    }
    if (requireNonEmptyTrim && !draft.trim()) {
      setError(emptyTrimError);
      return;
    }
    try {
      await onSave(draft);
      setEditing(false);
      setError("");
    } catch (e) {
      setDraft(value);
      setError(e instanceof Error ? e.message : "Save failed");
    }
  }

  function startEdit() {
    cancelingRef.current = false;
    setEditing(true);
    setError("");
  }

  const shown = display ?? (value.trim() || "");
  const editAriaLabel = fieldLabel
    ? `Edit ${fieldLabel}`
    : placeholder && placeholder !== "—"
      ? `Edit ${placeholder}`
      : "Edit field";

  if (editing) {
    return (
      <div
        className={`w-full min-w-[6rem] ${fullWidth ? "" : "max-w-[9rem]"} ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) setError("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              cancelingRef.current = true;
              setDraft(value);
              setError("");
              setEditing(false);
            }
            if (e.key === "Enter") {
              e.preventDefault();
              void commit();
            }
          }}
          onBlur={() => {
            if (cancelingRef.current) {
              cancelingRef.current = false;
              return;
            }
            void commit();
          }}
          placeholder={placeholder}
          className={`h-8 w-full rounded-md border border-mid-green/40 bg-white px-2 text-[12px] text-dark-primary outline-none focus:border-mid-green ${monospace ? "font-mono" : ""}`}
        />
        {error ? <p className="mt-0.5 text-[10px] text-rose-600">{error}</p> : null}
      </div>
    );
  }

  if (!shown && emptyActionLabel && emptyDisplay === "dash") {
    return (
      <button
        type="button"
        aria-label={emptyActionLabel}
        className="group/cell text-[12px] text-dark-primary/25 hover:text-mid-green focus-visible:text-mid-green"
        onClick={(e) => {
          e.stopPropagation();
          startEdit();
        }}
      >
        <span className="group-hover:hidden group-focus-visible/cell:hidden" aria-hidden>
          —
        </span>
        <span
          className="hidden underline decoration-dark-primary/20 group-hover:inline group-focus-visible/cell:inline"
          aria-hidden
        >
          {emptyActionLabel}
        </span>
      </button>
    );
  }

  if (!shown && emptyActionLabel) {
    return (
      <button
        type="button"
        className="text-[12px] text-mid-green/60 underline decoration-dark-primary/20 hover:text-mid-green"
        onClick={(e) => {
          e.stopPropagation();
          startEdit();
        }}
      >
        {emptyActionLabel}
      </button>
    );
  }

  return (
    <div
      className={`group flex w-full items-center gap-1 ${fullWidth ? "" : "max-w-[9rem]"} ${className}`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onDoubleClick={(e) => {
        e.stopPropagation();
        startEdit();
      }}
    >
      <span
        className={`min-w-0 flex-1 text-[12px] ${fullWidth ? "whitespace-normal break-words leading-snug" : "truncate"} ${shown ? "text-dark-primary" : "text-mid-green/50"}`}
        title={title ?? (shown || undefined)}
      >
        {shown || placeholder || "—"}
      </span>
      <button
        type="button"
        aria-label={editAriaLabel}
        className={`shrink-0 rounded p-0.5 text-mid-green hover:bg-dark-secondary/10 ${hover ? "opacity-100" : "opacity-0"} focus:opacity-100`}
        onClick={(e) => {
          e.stopPropagation();
          startEdit();
        }}
      >
        <Pencil className="h-3 w-3" />
      </button>
    </div>
  );
}