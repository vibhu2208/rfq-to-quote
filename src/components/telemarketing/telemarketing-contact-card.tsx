"use client";

import { format } from "date-fns";
import { Link2, Mail, Phone } from "lucide-react";
import { CallStatusDropdown } from "@/components/telemarketing/call-status-dropdown";
import { CallbackDueBadge } from "@/components/telemarketing/status-chip";
import {
  contactDisplayLabel,
  telHref,
  type TelemarketingContactRowData,
  type TelemarketingContactRowHandlers,
} from "@/components/telemarketing/telemarketing-contact-row";
import type { CallbackBadge } from "@/lib/telemarketing/callback-badge";

export function TelemarketingContactCard({
  row,
  badge,
  handlers,
}: {
  row: TelemarketingContactRowData;
  badge: CallbackBadge | null;
  handlers: Pick<
    TelemarketingContactRowHandlers,
    "onOpen" | "onStatusBefore" | "onStatusChange" | "onMoveToLead"
  >;
}) {
  const label = contactDisplayLabel(row);
  const altCount = row._count?.alternatives ?? 0;
  const phone = row.phone?.trim();
  const email = row.email?.trim();

  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={() => handlers.onOpen(row.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handlers.onOpen(row.id);
          }
        }}
        className="block w-full rounded-xl border border-dark-primary/8 bg-white p-3 text-left shadow-sm outline-none transition active:bg-[#f8f7f2] focus-visible:ring-2 focus-visible:ring-mid-green/30"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold text-dark-primary">
              {row.company?.trim() || "No company"}
            </p>
            {row.role?.trim() ? (
              <p className="mt-0.5 truncate text-[10px] font-medium uppercase tracking-wide text-mid-green">
                {row.role.trim()}
              </p>
            ) : null}
          </div>
          <div className="shrink-0 text-[11px]" onClick={(e) => e.stopPropagation()}>
            <CallStatusDropdown
              status={row.callStatus}
              contactLabel={label}
              onBeforeChange={(s) => handlers.onStatusBefore(row, s)}
              onChange={(s) => handlers.onStatusChange(row.id, s)}
              onMoveToLead={() => handlers.onMoveToLead(row)}
            />
          </div>
        </div>

        <div className="mt-2 flex items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-[13px] text-dark-primary">
            {row.name?.trim() || <span className="text-mid-green/60">Unnamed contact</span>}
          </p>
          {badge ? <CallbackDueBadge badge={badge} /> : null}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          {phone ? (
            <a
              href={telHref(phone)}
              aria-label={`Call ${label}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-dark-secondary px-3 text-[13px] font-medium text-background"
            >
              <Phone className="h-4 w-4" />
              <span className="font-mono text-[12px]">{phone}</span>
            </a>
          ) : (
            <span className="text-[12px] text-mid-green/60">No phone</span>
          )}
          {email ? (
            <a
              href={`mailto:${email}`}
              aria-label={`Email ${label}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex h-9 min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-dark-primary/10 px-3 text-[12px] text-dark-primary"
            >
              <Mail className="h-4 w-4 shrink-0 text-mid-green" />
              <span className="truncate">{email}</span>
            </a>
          ) : null}
        </div>

        <div className="mt-2.5 flex items-center gap-2 border-t border-dark-primary/6 pt-2 text-[11px] text-mid-green">
          <span className="truncate">{row.assignedTo?.name || row.assignedTo?.email || "Unassigned"}</span>
          <span aria-hidden>·</span>
          <span className="shrink-0">{format(new Date(row.createdAt), "d MMM yyyy")}</span>
          {altCount > 0 ? (
            <span className="ml-auto inline-flex shrink-0 items-center gap-1">
              <Link2 className="h-3 w-3" /> +{altCount} linked
            </span>
          ) : null}
        </div>
      </div>
    </li>
  );
}
