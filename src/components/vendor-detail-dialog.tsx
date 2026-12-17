"use client";

import { useEffect, useId, useRef } from "react";
import { Pencil, X } from "lucide-react";
import { formatCategoryDisplayLabel } from "@/lib/categories";
import { formatPartyCityState } from "@/lib/party-city-state";
import {
  dialogBackdropDismissProps,
  useDismissOnEscape,
} from "@/lib/dialog-dismiss";
import {
  resolveVendorDisplayContact,
  visibleVendorContacts,
} from "@/lib/vendor-detail-display";

export type VendorDetailParty = {
  code?: string | null;
  gstin?: string | null;
  remarks?: string | null;
  addresses?: Array<{
    city?: string | null;
    state?: string | null;
  }>;
};

export type VendorDetailData = {
  id: string;
  name: string;
  phone: string;
  email: string;
  whatsappId: string;
  preferredChannel: "EMAIL" | "WHATSAPP";
  active: boolean;
  declinedCount?: number;
  categories: Array<{
    category: string;
    subcategory: string;
    keywords: string[];
  }>;
  contacts: Array<{
    name: string;
    email: string;
    phone: string;
    role?: string;
    isPrimary: boolean;
  }>;
  party?: VendorDetailParty | null;
};

function fieldOrDash(value: string | null | undefined): string {
  const t = String(value ?? "").trim();
  return t || "—";
}

export function VendorDetailDialog({
  vendor,
  loading,
  onClose,
  onEdit,
}: {
  vendor: VendorDetailData;
  loading?: boolean;
  onClose: () => void;
  onEdit: () => void;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useDismissOnEscape(true, onClose);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      panelRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [vendor.id]);

  const billing = vendor.party?.addresses?.[0];
  const cityState = formatPartyCityState(billing?.city, billing?.state);
  const displayContact = resolveVendorDisplayContact(vendor);
  const contactsForDisplay = visibleVendorContacts(vendor.contacts);
  const keywords = [
    ...new Set(
      vendor.categories.flatMap((c) => c.keywords || []).filter(Boolean)
    ),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <button
        type="button"
        className="absolute inset-0 bg-dark-primary/40"
        aria-label="Close vendor detail"
        {...dialogBackdropDismissProps(onClose)}
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-background shadow-xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-light-green/20 px-6 py-4">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="truncate text-lg font-semibold text-dark-primary"
            >
              {vendor.name}
            </h2>
            <p className="mt-1 text-sm text-mid-green">
              {[vendor.party?.code, vendor.party?.gstin].filter(Boolean).join(" · ") ||
                "Vendor"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 p-1 text-mid-green hover:bg-light-green/20"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {loading ? (
            <p className="mb-3 text-xs text-mid-green">Loading vendor details…</p>
          ) : null}
          <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-mid-green">
                Company / code
              </dt>
              <dd className="mt-0.5 text-sm">{fieldOrDash(vendor.party?.code)}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-mid-green">
                Status
              </dt>
              <dd className="mt-0.5 text-sm">
                {vendor.active ? "Active" : "Inactive"}
                {(vendor.declinedCount ?? 0) > 0
                  ? " · Declined negotiation"
                  : ""}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-mid-green">
                Phone
              </dt>
              <dd className="mt-0.5 text-sm">{fieldOrDash(displayContact.phone)}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-mid-green">
                Email
              </dt>
              <dd className="mt-0.5 break-all text-sm">{fieldOrDash(displayContact.email)}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-mid-green">
                GSTIN
              </dt>
              <dd className="mt-0.5 font-mono text-sm">
                {fieldOrDash(vendor.party?.gstin)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-mid-green">
                City / state
              </dt>
              <dd className="mt-0.5 text-sm">{cityState || "—"}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-mid-green">
                Channel
              </dt>
              <dd className="mt-0.5 text-sm">
                {vendor.preferredChannel === "WHATSAPP" ? "WhatsApp" : "Email"}
                {vendor.whatsappId ? ` · ${vendor.whatsappId}` : ""}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[11px] uppercase tracking-wide text-mid-green">
                Categories
              </dt>
              <dd className="mt-1 flex flex-wrap gap-1">
                {vendor.categories.length ? (
                  vendor.categories.map((c) => (
                    <span
                      key={`${c.category}-${c.subcategory}`}
                      className="rounded bg-mid-green/10 px-2 py-0.5 text-xs text-mid-green"
                    >
                      {formatCategoryDisplayLabel(c.category)}
                      {c.subcategory ? ` / ${c.subcategory}` : ""}
                    </span>
                  ))
                ) : (
                  <span className="text-sm">—</span>
                )}
              </dd>
            </div>
            {keywords.length > 0 ? (
              <div className="sm:col-span-2">
                <dt className="text-[11px] uppercase tracking-wide text-mid-green">
                  Brands / keywords
                </dt>
                <dd className="mt-1 flex flex-wrap gap-1">
                  {keywords.map((kw) => (
                    <span
                      key={kw}
                      className="rounded bg-light-green/25 px-2 py-0.5 text-xs text-mid-green"
                    >
                      {kw}
                    </span>
                  ))}
                </dd>
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <dt className="text-[11px] uppercase tracking-wide text-mid-green">
                Notes
              </dt>
              <dd className="mt-0.5 whitespace-pre-wrap text-sm">
                {fieldOrDash(vendor.party?.remarks)}
              </dd>
            </div>
            {contactsForDisplay.length > 0 ? (
              <div className="sm:col-span-2">
                <dt className="text-[11px] uppercase tracking-wide text-mid-green">
                  Points of contact
                </dt>
                <dd className="mt-2 space-y-2">
                  {contactsForDisplay.map((c, i) => (
                    <div
                      key={`${c.name}-${c.email}-${i}`}
                      className="rounded-lg bg-white/50 px-3 py-2 text-sm"
                    >
                      <p className="font-medium">
                        {c.name || "—"}
                        {c.isPrimary ? (
                          <span className="ml-2 text-[10px] font-medium uppercase text-mid-green">
                            Primary
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-mid-green">
                        {[c.role, c.email, c.phone].filter(Boolean).join(" · ") ||
                          "—"}
                      </p>
                    </div>
                  ))}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-light-green/20 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-sm text-mid-green hover:bg-light-green/20"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-mid-green px-3 py-1.5 text-sm font-medium text-background hover:bg-dark-secondary"
          >
            <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
            Edit
          </button>
        </div>
      </div>
    </div>
  );
}