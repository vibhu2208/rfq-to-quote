"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  Flag,
  ListChecks,
  Search,
  Trash2,
  UserRound,
} from "lucide-react";
import {
  leadOwnerInitials,
  leadOwnerLabel,
  leadOwnerOptions,
  type LeadOwnerOption,
} from "@/components/leads/leads-workbench-helpers";
import {
  LEAD_PRIORITIES,
  LEAD_PRIORITY_LABELS,
  LEAD_STAGES,
  LEAD_STAGE_LABELS,
} from "@/lib/leads/constants";

export function LeadBulkActionsMenu({
  open,
  selectedCount,
  busy,
  canAssign,
  users,
  onToggle,
  onAssign,
  onStage,
  onPriority,
  onDelete,
}: {
  open: boolean;
  selectedCount: number;
  busy: boolean;
  canAssign: boolean;
  users: readonly LeadOwnerOption[];
  onToggle: () => void;
  onAssign: (userId: string | null) => void;
  onStage: (stage: string) => void;
  onPriority: (priority: string) => void;
  onDelete: () => void;
}) {
  const [ownerQuery, setOwnerQuery] = useState("");
  const owners = useMemo(() => leadOwnerOptions(users), [users]);
  const filteredOwners = useMemo(() => {
    const q = ownerQuery.trim().toLowerCase();
    if (!q) return owners;
    return owners.filter((user) =>
      `${user.name} ${user.email}`.toLowerCase().includes(q)
    );
  }, [ownerQuery, owners]);
  const disabled = busy || selectedCount === 0;

  return (
    <div className="relative" data-bulk-actions="">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Bulk actions"
        className={`inline-flex h-9 items-center gap-1.5 rounded-full border border-dark-primary/10 bg-white px-3 text-sm font-medium text-dark-primary hover:bg-dark-secondary/[0.04] ${
          open || selectedCount > 0 ? "bg-mid-green/15" : ""
        }`}
      >
        <ListChecks className="h-3.5 w-3.5" strokeWidth={1.75} />
        Bulk actions
        {selectedCount > 0 ? (
          <span className="rounded-full bg-dark-primary px-1.5 py-0.5 text-[10px] font-semibold text-background">
            {selectedCount}
          </span>
        ) : null}
        <ChevronDown className="h-3.5 w-3.5 text-mid-green" />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label="Bulk actions"
          className="absolute left-0 top-full z-40 mt-1.5 max-h-[min(28rem,70vh)] w-64 overflow-y-auto rounded-xl border border-dark-primary/10 bg-white shadow-[0_16px_40px_rgba(11,43,38,0.2)]"
        >
          <div className="border-b border-dark-primary/8 px-3 py-2">
            <p className="text-xs font-semibold text-dark-primary">
              {selectedCount > 0
                ? `${selectedCount} lead${selectedCount === 1 ? "" : "s"} selected`
                : "Select leads first"}
            </p>
            <p className="mt-0.5 text-[11px] text-mid-green">
              Assign, change stage, priority, or delete
            </p>
          </div>

          {canAssign ? (
            <div className="border-b border-dark-primary/8 py-1">
              <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-mid-green">
                Assign to
              </p>
              {owners.length > 6 ? (
                <label className="relative mx-2 mb-1 block">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mid-green/70" />
                  <input
                    value={ownerQuery}
                    onChange={(e) => setOwnerQuery(e.target.value)}
                    placeholder="Search owner"
                    className="h-8 w-full rounded-lg bg-dark-secondary/[0.05] pl-7 pr-2 text-xs outline-none focus:ring-1 focus:ring-mid-green/30"
                  />
                </label>
              ) : null}
              <div className="max-h-36 overflow-y-auto">
                <button
                  type="button"
                  role="menuitem"
                  disabled={disabled}
                  onClick={() => onAssign(null)}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-dark-primary hover:bg-dark-secondary/[0.05] disabled:opacity-50"
                >
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-dark-secondary/10 text-mid-green">
                    <UserRound className="h-3 w-3" />
                  </span>
                  Unassigned
                </button>
                {filteredOwners.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    role="menuitem"
                    disabled={disabled}
                    onClick={() => onAssign(user.id)}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-dark-primary hover:bg-dark-secondary/[0.05] disabled:opacity-50"
                  >
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-mid-green/15 text-[10px] font-semibold">
                      {leadOwnerInitials(user) || "?"}
                    </span>
                    <span className="min-w-0 truncate">{leadOwnerLabel(user)}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="border-b border-dark-primary/8 py-1">
            <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-mid-green">
              Stage
            </p>
            {LEAD_STAGES.map((stage) => (
              <button
                key={stage}
                type="button"
                role="menuitem"
                disabled={disabled}
                onClick={() => onStage(stage)}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-dark-primary hover:bg-dark-secondary/[0.05] disabled:opacity-50"
              >
                <Flag className="h-3.5 w-3.5 text-mid-green" />
                {LEAD_STAGE_LABELS[stage]}
              </button>
            ))}
          </div>

          <div className="border-b border-dark-primary/8 py-1">
            <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-mid-green">
              Priority
            </p>
            <div className="flex flex-wrap gap-1 px-3 py-1.5">
              {LEAD_PRIORITIES.map((priority) => (
                <button
                  key={priority}
                  type="button"
                  role="menuitem"
                  disabled={disabled}
                  onClick={() => onPriority(priority)}
                  className="rounded-full bg-dark-secondary/[0.06] px-2.5 py-1 text-xs font-medium text-dark-primary hover:bg-mid-green/15 disabled:opacity-50"
                >
                  {LEAD_PRIORITY_LABELS[priority]}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            role="menuitem"
            disabled={disabled}
            onClick={onDelete}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete selected
          </button>
        </div>
      ) : null}
    </div>
  );
}
