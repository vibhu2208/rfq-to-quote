"use client";

import { format } from "date-fns";
import type { ReactNode } from "react";
import { Archive, ChevronDown, ChevronRight, Clock, Phone, Plus, UserRound } from "lucide-react";
import type { TelemarketingCallStatus } from "@prisma/client";
import { CallStatusDropdown } from "@/components/telemarketing/call-status-dropdown";
import { InlineEditableCell } from "@/components/telemarketing/inline-editable-cell";
import { CallbackDueBadge } from "@/components/telemarketing/status-chip";
import type { CallbackBadge } from "@/lib/telemarketing/callback-badge";
import { useCrmPermissions } from "@/lib/access/client";

export type TelemarketingUserRef = { id: string; name: string; email: string };

export type TelemarketingContactRowData = {
  id: string;
  name: string;
  company: string;
  role: string;
  phone: string;
  email: string;
  source: string;
  tags: string[];
  callStatus: TelemarketingCallStatus;
  createdAt: string;
  updatedAt: string;
  assignedTo: TelemarketingUserRef | null;
  reminders: Array<{ id: string; type: string; dueAt: string; notes: string }>;
  _count?: { alternatives: number };
};

export type TelemarketingContactRowHandlers = {
  onOpen: (id: string) => void;
  onToggleExpand: (row: TelemarketingContactRowData) => void;
  onAddAlternative: (row: TelemarketingContactRowData) => void;
  onPatchField: (id: string, field: string, value: string) => Promise<void>;
  onStatusBefore: (
    row: TelemarketingContactRowData,
    next: TelemarketingCallStatus
  ) => boolean | void;
  onStatusChange: (id: string, next: TelemarketingCallStatus) => void | Promise<void>;
  onMoveToLead: (row: TelemarketingContactRowData) => void;
  onArchive: (row: TelemarketingContactRowData) => void;
  onAssign: (id: string, userId: string | null) => void;
};

export function contactDisplayLabel(row: Pick<TelemarketingContactRowData, "name" | "company" | "phone">) {
  return row.name?.trim() || row.company?.trim() || row.phone?.trim() || "contact";
}

export function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function TelemarketingContactRow({
  row,
  serial,
  child = false,
  expanded,
  archivedView,
  users,
  badge,
  handlers,
}: {
  row: TelemarketingContactRowData;
  serial: number;
  child?: boolean;
  expanded: boolean;
  archivedView: boolean;
  users: TelemarketingUserRef[];
  badge: CallbackBadge | null;
  handlers: TelemarketingContactRowHandlers;
}) {
  const altCount = row._count?.alternatives ?? 0;
  const label = contactDisplayLabel(row);
  const stickyBg = child ? "bg-[#f4f6f5]" : "bg-white group-hover:bg-[#f8f7f2]";

  return (
    <tr
      className={`group border-t border-dark-primary/6 text-[12px] transition-colors ${
        child ? "bg-dark-secondary/[0.04]" : "cursor-pointer hover:bg-[#f8f7f2]"
      }`}
      onClick={() => {
        if (!child) handlers.onOpen(row.id);
      }}
    >
      <td className="whitespace-nowrap px-2 py-2 text-[11px] tabular-nums text-dark-primary/40">
        <div className="flex items-center gap-0.5">
          {!child && altCount > 0 ? (
            <button
              type="button"
              className="rounded p-0.5 text-mid-green hover:bg-dark-secondary/10"
              title={`${expanded ? "Hide" : "Show"} ${altCount} linked contact${altCount === 1 ? "" : "s"}`}
              aria-expanded={expanded}
              onClick={(e) => {
                e.stopPropagation();
                handlers.onToggleExpand(row);
              }}
            >
              {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          ) : (
            <span className="inline-block w-4" />
          )}
          {child ? <span className="text-mid-green">↳</span> : serial}
        </div>
      </td>
      <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-1">
          <div className="min-w-0">
            <InlineEditableCell
              value={row.company}
              placeholder="No company"
              fieldLabel="Company"
              fullWidth
              className="font-medium"
              onSave={(v) => handlers.onPatchField(row.id, "company", v)}
            />
            {row.role?.trim() ? (
              <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-mid-green">
                {row.role.trim()}
              </p>
            ) : null}
          </div>
          {!child ? (
            <button
              type="button"
              title="Add alternative contact"
              aria-label={`Add alternative contact for ${label}`}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-mid-green/25 bg-light-green/25 text-mid-green opacity-0 transition hover:bg-light-green/40 focus-visible:opacity-100 group-hover:opacity-100"
              onClick={(e) => {
                e.stopPropagation();
                handlers.onAddAlternative(row);
              }}
            >
              <Plus className="h-3 w-3" />
            </button>
          ) : null}
        </div>
      </td>
      <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
        <InlineEditableCell
          value={row.name}
          placeholder="Unnamed contact"
          fieldLabel={row.company?.trim() || row.name?.trim() || "contact"}
          className="min-w-0 max-w-full"
          title={row.name?.trim() || undefined}
          requireNonEmptyTrim
          onSave={(v) => handlers.onPatchField(row.id, "name", v)}
        />
      </td>
      <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-1">
          {row.phone?.trim() ? (
            <a
              href={telHref(row.phone)}
              aria-label={`Call ${label}`}
              title={`Call ${row.phone}`}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-light-green/30 text-dark-secondary hover:bg-dark-secondary hover:text-background"
              onClick={(e) => e.stopPropagation()}
            >
              <Phone className="h-3 w-3" />
            </a>
          ) : null}
          <div className="min-w-0 flex-1">
            <InlineEditableCell
              value={row.phone}
              emptyActionLabel="Add phone"
              emptyDisplay="dash"
              fieldLabel="Phone"
              monospace
              onSave={(v) => handlers.onPatchField(row.id, "phone", v)}
            />
          </div>
        </div>
      </td>
      <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
        <InlineEditableCell
          value={row.email}
          emptyActionLabel="Add email"
          emptyDisplay="dash"
          fieldLabel="Email"
          onSave={(v) => handlers.onPatchField(row.id, "email", v)}
        />
      </td>
      <td
        className={`sticky right-[6.75rem] z-20 w-[11.75rem] border-l border-dark-primary/8 px-2 py-2 shadow-[-8px_0_12px_rgba(11,43,38,0.06)] ${stickyBg}`}
        onClick={(e) => e.stopPropagation()}
      >
        <CallStatusDropdown
          status={row.callStatus}
          contactLabel={label}
          onBeforeChange={(s) => handlers.onStatusBefore(row, s)}
          onChange={(s) => handlers.onStatusChange(row.id, s)}
          onMoveToLead={() => handlers.onMoveToLead(row)}
        />
        {badge ? (
          <div className="mt-1">
            <CallbackDueBadge badge={badge} />
          </div>
        ) : null}
      </td>
      <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
        <AssigneeSelect
          value={row.assignedTo?.id || ""}
          users={users}
          label={`Assignee for ${label}`}
          onChange={(id) => handlers.onAssign(row.id, id)}
          displayName={row.assignedTo?.name || row.assignedTo?.email || "Unassigned"}
        />
      </td>
      <td className="whitespace-nowrap px-2 py-2 text-[11px] text-mid-green">
        {format(new Date(row.createdAt), "d MMM yyyy")}
      </td>
      <td
        className={`sticky right-0 z-20 w-[6.75rem] border-l border-dark-primary/8 px-2 py-2 shadow-[-8px_0_12px_rgba(11,43,38,0.08)] ${stickyBg}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1">
          <IconAction label="Open timeline" onClick={() => handlers.onOpen(row.id)} tone="green">
            <Clock className="h-4 w-4" />
          </IconAction>
          <IconAction label="Mark as lead" onClick={() => handlers.onMoveToLead(row)} tone="green-fill">
            <UserRound className="h-4 w-4" />
          </IconAction>
          <IconAction
            label={archivedView ? "Restore contact" : "Archive contact"}
            onClick={() => handlers.onArchive(row)}
            tone={archivedView ? "green" : "danger"}
          >
            <Archive className="h-4 w-4" />
          </IconAction>
        </div>
      </td>
    </tr>
  );
}

export function AssigneeSelect({
  value,
  users,
  label,
  onChange,
  displayName,
}: {
  value: string;
  users: TelemarketingUserRef[];
  label: string;
  onChange: (userId: string | null) => void;
  displayName?: string;
}) {
  const perms = useCrmPermissions();
  if (!perms.canAssignTelemarketing) {
    return (
      <span className="block truncate text-[11px] font-medium text-dark-primary">
        {displayName || "Unassigned"}
      </span>
    );
  }
  return (
    <div className="relative w-full min-w-[7.5rem] max-w-[9.5rem]">
      <select
        className="h-8 w-full appearance-none rounded-lg border-0 bg-dark-primary/[0.05] py-1.5 pl-2.5 pr-7 text-[11px] font-medium text-dark-primary outline-none hover:bg-dark-primary/[0.08] focus:ring-1 focus:ring-mid-green/30"
        value={value}
        aria-label={label}
        onChange={(e) => onChange(e.target.value ? e.target.value : null)}
      >
        <option value="">Unassigned</option>
        {users.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name || u.email}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-dark-primary/55" />
    </div>
  );
}

function IconAction({
  children,
  label,
  onClick,
  tone,
}: {
  children: ReactNode;
  label: string;
  onClick: () => void;
  tone: "green" | "green-fill" | "danger";
}) {
  const cls =
    tone === "green-fill"
      ? "bg-dark-secondary text-background hover:bg-dark-primary"
      : tone === "danger"
        ? "border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
        : "border border-mid-green/25 bg-light-green/25 text-mid-green hover:bg-light-green/40";
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md ${cls}`}
    >
      {children}
    </button>
  );
}
