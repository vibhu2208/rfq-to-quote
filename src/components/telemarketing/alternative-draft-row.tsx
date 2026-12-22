"use client";

import { Trash2 } from "lucide-react";

export type AlternativeDraft = { name: string; phone: string; email: string; role: string };

const inputClass =
  "h-8 min-w-0 flex-1 rounded-md border border-dark-primary/10 bg-white px-2.5 text-[12px] text-dark-primary outline-none focus:border-mid-green/50 focus:ring-1 focus:ring-mid-green/20";

export function AlternativeDraftRow({
  parentLabel,
  draft,
  error,
  onChange,
  onSave,
  onDiscard,
}: {
  parentLabel: string;
  draft: AlternativeDraft;
  error?: string;
  onChange: (next: AlternativeDraft) => void;
  onSave: () => void;
  onDiscard: () => void;
}) {
  return (
    <tr className="border-t border-dark-primary/6 bg-light-green/10">
      <td className="px-2 py-2 text-center text-mid-green">↳</td>
      <td className="px-2 py-2" colSpan={8}>
        <div className="flex flex-col gap-1.5">
          <p className="text-[11px] font-medium text-mid-green">
            New linked contact for <span className="text-dark-primary">{parentLabel}</span>
          </p>
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              onSave();
            }}
          >
            <input
              className={inputClass}
              placeholder="Name"
              aria-label="Linked contact name"
              value={draft.name}
              autoFocus
              onChange={(e) => onChange({ ...draft, name: e.target.value })}
            />
            <input
              className={inputClass}
              placeholder="Role"
              aria-label="Linked contact role"
              value={draft.role}
              onChange={(e) => onChange({ ...draft, role: e.target.value })}
            />
            <input
              className={inputClass}
              placeholder="Phone"
              aria-label="Linked contact phone"
              inputMode="tel"
              value={draft.phone}
              onChange={(e) => onChange({ ...draft, phone: e.target.value })}
            />
            <input
              className={inputClass}
              placeholder="Email"
              aria-label="Linked contact email"
              type="email"
              value={draft.email}
              onChange={(e) => onChange({ ...draft, email: e.target.value })}
            />
            <button
              type="submit"
              className="h-8 rounded-md bg-dark-secondary px-3 text-[12px] font-medium text-background hover:bg-dark-primary"
            >
              Save
            </button>
            <button
              type="button"
              title="Discard"
              aria-label="Discard alternative contact draft"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
              onClick={onDiscard}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </form>
          {error ? (
            <p className="text-[11px] text-rose-600">{error}</p>
          ) : (
            <p className="text-[10px] text-mid-green/80">Phone or email is required.</p>
          )}
        </div>
      </td>
    </tr>
  );
}
