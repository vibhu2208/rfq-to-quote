"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, RefreshCw, Search, X } from "lucide-react";
import { MasterDetailDialog } from "@/components/master-detail-dialog";
import { ClientOnboardDialog } from "@/components/client-onboard-dialog";
import {
  ClientContactsEditor,
  type ClientContact,
} from "@/components/client-contacts-editor";
import { ClientGstLookupDialog } from "@/components/client-gst-lookup-dialog";
import { ClientRelatedWork } from "@/components/client-related-work";
import {
  buildClientsListCommittedSearch,
  clientsListUrlPath,
  parseClientsListUrlState,
  parseClientsPageParam,
  shouldResetClientsPageOnSearch,
} from "@/lib/clients-list-url";
import { useListSearchParamsSync } from "@/lib/use-list-search-params-sync";
import { oneBasedListPageSlice } from "@/lib/products-list-url";
import { useSyncOneBasedListPageUrl } from "@/lib/use-sync-list-page-url";
import { prepareClientMasterDetailView } from "@/lib/client-master-display";
import { partyClientDisplay } from "@/lib/party-display-name";
import { formatPartyCityState } from "@/lib/party-city-state";
import { formatPartyTypeLabel } from "@/lib/party-type-label";
import { clientsListLoadSettles } from "@/lib/clients-list-fetch";
import {
  clientsListCountPillText,
  clientsListTableIsBusy,
} from "@/lib/clients-list-loading";
import {
  clientListTypeFilterIsActive,
  normalizeClientListTypeFilter,
} from "@/lib/clients-list-filters";
import { clientsListTableMinWidthClass } from "@/lib/clients-list-table";
import { normalizePartySearchQuery } from "@/lib/party-search";

type BillingAddress = {
  id?: string;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  district?: string | null;
  state: string;
  stateCode: string;
  postalCode: string;
};

type Client = {
  id: string;
  code: string;
  legalName: string;
  tradeName: string | null;
  gstin: string | null;
  gstinLegalName?: string | null;
  pan?: string | null;
  email: string | null;
  phone: string | null;
  phone2?: string | null;
  website?: string | null;
  placeOfSupplyCode: string | null;
  gstinVerifiedAt: string | null;
  gstinStatus: string | null;
  clientTypeName?: string | null;
  sourceClientId?: string | null;
  ledgerGroup?: string | null;
  managedByName?: string | null;
  masterData?: Record<string, unknown> | null;
  active: boolean;
  billingAddress: BillingAddress | null;
  contacts?: ClientContact[];
  buyerDisplayAlias?: string | null;
};

function clientMasterFallback(c: Client): Record<string, unknown> {
  const display = partyClientDisplay({
    legalName: c.legalName,
    tradeName: c.tradeName,
    gstinLegalName: c.gstinLegalName,
    code: c.code,
    sourceClientId: c.sourceClientId,
  });
  return {
    ClientID: c.sourceClientId || c.code,
    ClientName: display.primary,
    ClientAccName: c.tradeName,
    ClientTypeName: c.clientTypeName,
    GSTIN: c.gstin,
    ClientPAN: c.pan,
    ClientEmail: c.email,
    ClientPhone1: c.phone,
    ClientPhone2: c.phone2,
    ClientWeb: c.website,
    CityName: c.billingAddress?.city,
    StateName: c.billingAddress?.state,
    ClientAddress: c.billingAddress?.addressLine1,
    ClientPinCode: c.billingAddress?.postalCode,
    LedgerGroupName: c.ledgerGroup,
    ManageName: c.managedByName,
  };
}

function hasMasterFields(data: unknown): data is Record<string, unknown> {
  return Boolean(data && typeof data === "object" && Object.keys(data as object).length > 0);
}

const PAGE_SIZE = 100;

const fieldClass =
  "h-9 shrink-0 rounded-full border-0 bg-dark-secondary/[0.05] px-3 text-[13px] text-dark-primary outline-none placeholder:text-mid-green/65 focus:bg-white focus:ring-1 focus:ring-mid-green/30";

export default function ClientsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [clients, setClients] = useState<Client[]>([]);
  const [q, setQ] = useState(() => searchParams.get("q") || "");
  const [debouncedQ, setDebouncedQ] = useState(() =>
    normalizePartySearchQuery(searchParams.get("q") || "")
  );
  const [type, setType] = useState(() => searchParams.get("type") || "");
  const [gst, setGst] = useState(() => searchParams.get("gst") || "");
  const [vendor, setVendor] = useState(() => searchParams.get("vendor") || "");
  const [types, setTypes] = useState<string[]>([]);
  const effectiveType = useMemo(
    () => normalizeClientListTypeFilter(type, types),
    [type, types]
  );
  const pageFromUrl = useMemo(
    () => parseClientsPageParam(searchParams.get("page")),
    [searchParams]
  );
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [rangeLabel, setRangeLabel] = useState<{ from: number; to: number; total: number } | null>(
    null
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [detail, setDetail] = useState<Client | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const detailOpenEpochRef = useRef(0);
  const [gstLookup, setGstLookup] = useState<Client | null>(null);

  const debouncedQRef = useRef(debouncedQ);
  const searchParamsForQRef = useRef(searchParams);
  searchParamsForQRef.current = searchParams;
  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const qRef = useRef(q);
  const debouncedQForSyncRef = useRef(debouncedQ);
  const typeRef = useRef(type);
  const gstRef = useRef(gst);
  const vendorRef = useRef(vendor);
  const pageFromUrlRef = useRef(pageFromUrl);

  qRef.current = q;
  debouncedQForSyncRef.current = debouncedQ;
  typeRef.current = type;
  gstRef.current = gst;
  vendorRef.current = vendor;
  pageFromUrlRef.current = pageFromUrl;

  const noteListUrlWrite = useListSearchParamsSync<
    ReturnType<typeof parseClientsListUrlState>
  >({
    searchParams,
    parseFromUrl: parseClientsListUrlState,
    applyFromUrl: useCallback((parsed: ReturnType<typeof parseClientsListUrlState>) => {
      setQ(parsed.q);
      const normalized = normalizePartySearchQuery(parsed.q);
      setDebouncedQ(normalized);
      debouncedQRef.current = normalized;
      setType(parsed.type);
      setGst(parsed.gst);
      setVendor(parsed.vendor);
    }, []),
    buildCommittedSearch: useCallback(
      () =>
        buildClientsListCommittedSearch({
          q: debouncedQForSyncRef.current,
          type: typeRef.current,
          gst: gstRef.current,
          vendor: vendorRef.current,
          page: pageFromUrlRef.current,
        }),
      []
    ),
    isQueryDebounceActive: useCallback(
      () => qRef.current.trim() !== debouncedQForSyncRef.current,
      []
    ),
  });

  useEffect(() => {
    debouncedQRef.current = debouncedQ;
  }, [debouncedQ]);

  useEffect(() => {
    // Only the search box should schedule debounced `q`. Do not tie this effect to
    // `searchParams` (type/gst/vendor/pager): that aborted in-flight loads without
    // starting a replacement when filters changed while search was idle.
    const timeout = setTimeout(() => {
      const next = normalizePartySearchQuery(q);
      const previous = debouncedQRef.current;
      setDebouncedQ(next);
      debouncedQRef.current = next;
      if (shouldResetClientsPageOnSearch(previous, next)) {
        const params = new URLSearchParams(searchParamsForQRef.current.toString());
        if (next) params.set("q", next);
        else params.delete("q");
        params.delete("page");
        noteListUrlWrite(params);
        router.replace(clientsListUrlPath(params));
      }
    }, 250);
    return () => clearTimeout(timeout);
  }, [q, router, noteListUrlWrite]);

  const replaceListUrl = useCallback(
    (patch: Record<string, string | null | undefined>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value == null || value === "") params.delete(key);
        else params.set(key, value);
      }
      noteListUrlWrite(params);
      router.replace(clientsListUrlPath(params));
    },
    [router, searchParams, noteListUrlWrite]
  );

  useEffect(() => {
    const normalized = normalizeClientListTypeFilter(type, types);
    if (normalized === type) return;
    setType(normalized);
    if (type.trim()) {
      replaceListUrl({ type: normalized || null });
    }
  }, [type, types, replaceListUrl]);

  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setLoading(true);
    const params = new URLSearchParams({
      active: "true",
      page: String(pageFromUrl),
      pageSize: String(PAGE_SIZE),
    });
    if (debouncedQ) params.set("q", debouncedQ);
    if (effectiveType) params.set("type", effectiveType);
    if (gst) params.set("gst", gst);
    if (vendor) params.set("vendor", vendor);
    try {
      const res = await fetch(`/api/parties?${params}`, { signal: ac.signal });
      const data = await res.json();
      if (!clientsListLoadSettles(requestId, requestIdRef.current)) return;
      if (Array.isArray(data)) {
        setClients(data);
        setTotal(data.length);
      } else {
        setClients(Array.isArray(data.items) ? data.items : []);
        setTotal(typeof data.total === "number" ? data.total : 0);
        if (Array.isArray(data.types)) setTypes(data.types);
      }
      const loadedTotal =
        typeof data.total === "number" ? data.total : Array.isArray(data) ? data.length : 0;
      const slice = oneBasedListPageSlice({
        page:
          typeof data.page === "number" ? data.page : pageFromUrl,
        total: loadedTotal,
        pageSize: PAGE_SIZE,
      });
      setRangeLabel({ from: slice.from, to: slice.to, total: loadedTotal });
    } catch (err) {
      if (ac.signal.aborted) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
    } finally {
      if (clientsListLoadSettles(requestId, requestIdRef.current)) {
        setLoading(false);
      }
    }
  }, [debouncedQ, pageFromUrl, effectiveType, gst, vendor]);

  useEffect(() => {
    void load();
  }, [load]);

  function closeDetail() {
    detailOpenEpochRef.current += 1;
    setDetail(null);
    setDetailLoading(false);
  }

  async function openDetail(client: Client) {
    const epoch = ++detailOpenEpochRef.current;
    setDetail(client);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/parties/${client.id}`);
      const data = await res.json();
      if (epoch !== detailOpenEpochRef.current) return;
      if (res.ok) setDetail(data);
    } finally {
      if (epoch === detailOpenEpochRef.current) {
        setDetailLoading(false);
      }
    }
  }

  function openGstLookup(client: Client) {
    setGstLookup(client);
    setMessage("");
  }

  const { page: listPage, totalPages, from, to } = useMemo(
    () =>
      oneBasedListPageSlice({
        page: pageFromUrl,
        total,
        pageSize: PAGE_SIZE,
      }),
    [pageFromUrl, total]
  );
  const filtered = Boolean(
    debouncedQ || clientListTypeFilterIsActive(type, types) || gst || vendor
  );
  const tableBusy = clientsListTableIsBusy(loading, clients.length > 0);
  const countPill = clientsListCountPillText(
    loading,
    total,
    clients.length > 0
  );

  const goPage = useCallback(
    (next: number) => {
      const clamped = Math.max(1, Math.min(next, totalPages));
      replaceListUrl({ page: clamped <= 1 ? null : String(clamped) });
    },
    [replaceListUrl, totalPages]
  );

  useSyncOneBasedListPageUrl({
    pageParamRaw: searchParams.get("page"),
    pageFromUrl,
    total,
    pageSize: PAGE_SIZE,
    pending: loading,
    replacePage: goPage,
  });

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-white/80 shadow-[0_4px_16px_rgba(11,43,38,0.06)]">
      <form
        onSubmit={(e) => e.preventDefault()}
        autoComplete="off"
        className="shrink-0 px-4 py-2.5"
      >
        <div className="flex flex-nowrap items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex shrink-0 items-center gap-2">
            <h1 className="text-lg font-semibold tracking-tight text-dark-primary">Clients</h1>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${
                tableBusy
                  ? "bg-mid-green/15 text-mid-green"
                  : "bg-dark-secondary/8 text-mid-green"
              }`}
              aria-live="polite"
            >
              {countPill}
            </span>
          </div>

          <div className="relative min-w-[8rem] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mid-green/70"
              strokeWidth={1.5}
            />
            <input
              type="search"
              value={q}
              autoComplete="off"
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, GSTIN, client ID, type…"
              aria-label="Search clients"
              className="h-9 w-full rounded-full border-0 bg-dark-secondary/[0.05] pl-9 pr-3 text-sm outline-none placeholder:text-mid-green/60 focus:bg-white focus:ring-1 focus:ring-mid-green/30"
            />
          </div>

          <select
            value={effectiveType}
            onChange={(e) => {
              setType(e.target.value);
              replaceListUrl({ type: e.target.value || null, page: null });
            }}
            aria-label="Client type"
            className={`${fieldClass} max-w-[11rem]`}
          >
            <option value="">Type</option>
            {types.map((name) => (
              <option key={name} value={name}>
                {formatPartyTypeLabel(name) || name}
              </option>
            ))}
          </select>

          <select
            value={gst}
            onChange={(e) => {
              setGst(e.target.value);
              replaceListUrl({ gst: e.target.value || null, page: null });
            }}
            aria-label="GST"
            className={`${fieldClass} w-[6.5rem]`}
          >
            <option value="">GST</option>
            <option value="yes">With GST</option>
            <option value="no">Without GST</option>
          </select>

          <label className="inline-flex h-9 shrink-0 cursor-pointer items-center rounded-full bg-dark-secondary/[0.05] px-3 text-[13px] font-medium text-mid-green transition hover:bg-light-green/20 has-[:checked]:bg-mid-green has-[:checked]:text-background">
            <input
              type="checkbox"
              checked={vendor === "1"}
              onChange={(e) => {
                const next = e.target.checked ? "1" : "";
                setVendor(next);
                replaceListUrl({ vendor: next || null, page: null });
              }}
              className="sr-only"
            />
            Vendor
          </label>

          {filtered ? (
            <button
              type="button"
              onClick={() => {
                setQ("");
                setType("");
                setGst("");
                setVendor("");
                replaceListUrl({ q: null, type: null, gst: null, vendor: null, page: null });
              }}
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-sm text-mid-green hover:bg-light-green/15"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
              Clear
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setMessage("");
              setModalOpen(true);
            }}
            className="ml-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-mid-green px-3.5 text-sm font-medium text-background hover:bg-dark-secondary"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
            Onboard
          </button>
        </div>
        {message && !modalOpen ? (
          <p className="mt-2 text-xs text-mid-green">{message}</p>
        ) : null}
      </form>

      <div
        className="relative min-h-0 flex-1 overflow-auto"
        aria-busy={loading || undefined}
      >
        <table
          className={`w-full table-fixed text-left text-sm ${clientsListTableMinWidthClass}`}
        >
          <colgroup>
            <col className="w-[7.5rem]" />
            <col />
            <col className="w-[8.5rem]" />
            <col className="w-[10.5rem]" />
            <col className="w-[9rem]" />
            <col className="w-[8rem]" />
            <col className="w-[8.5rem]" />
            <col className="w-[3rem]" />
          </colgroup>
          <thead className="sticky top-0 z-10 border-t border-light-green/20 bg-[#fbfaf6] text-[10px] uppercase tracking-wide text-mid-green">
            <tr>
              <th className="whitespace-nowrap px-3 py-2 font-medium">Client ID</th>
              <th className="whitespace-nowrap px-3 py-2 font-medium">Client</th>
              <th className="whitespace-nowrap px-3 py-2 font-medium">Type</th>
              <th className="whitespace-nowrap px-3 py-2 font-medium">GSTIN</th>
              <th className="whitespace-nowrap px-3 py-2 font-medium">City</th>
              <th className="whitespace-nowrap px-3 py-2 font-medium">Phone</th>
              <th className="whitespace-nowrap px-3 py-2 font-medium">Contact</th>
              <th className="px-2 py-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {loading && clients.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-12 text-center text-sm text-mid-green">
                  Loading…
                </td>
              </tr>
            ) : clients.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-12 text-center text-sm text-mid-green">
                  {filtered ? "No clients match these filters." : "No clients yet. Onboard a client to start."}
                </td>
              </tr>
            ) : (
              clients.map((c) => {
                const primary = c.contacts?.find((x) => x.isPrimary) || c.contacts?.[0];
                const contactName = primary?.name || c.managedByName;
                const extra =
                  (c.contacts?.length || 0) > 1 ? ` +${(c.contacts?.length || 0) - 1}` : "";
                const display = partyClientDisplay({
                  legalName: c.legalName,
                  tradeName: c.tradeName,
                  gstinLegalName: c.gstinLegalName,
                  code: c.code,
                  sourceClientId: c.sourceClientId,
                });
                return (
                  <tr
                    key={c.id}
                    className={`cursor-pointer border-t border-light-green/15 hover:bg-light-green/10 ${
                      tableBusy ? "pointer-events-none opacity-45" : ""
                    }`}
                    onClick={() => openDetail(c)}
                  >
                    <td className="px-3 py-2 align-middle font-medium">
                      {c.sourceClientId || c.code}
                    </td>
                    <td className="px-3 py-2 align-middle">
                      <span className="block truncate">{display.primary}</span>
                      {c.buyerDisplayAlias ? (
                        <span className="mt-0.5 block truncate text-xs text-mid-green">
                          Billed as {c.buyerDisplayAlias}
                        </span>
                      ) : display.secondary ? (
                        <span className="mt-0.5 block truncate text-xs text-mid-green">
                          {display.secondary}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 align-middle">
                      <span className="rounded px-2 py-0.5 text-xs bg-mid-green/20 text-mid-green">
                        {formatPartyTypeLabel(c.clientTypeName) || "—"}
                      </span>
                    </td>
                    <td className="px-3 py-2 align-middle font-mono text-xs">{c.gstin || "—"}</td>
                    <td className="truncate px-3 py-2 align-middle text-xs text-mid-green">
                      {formatPartyCityState(
                        c.billingAddress?.city,
                        c.billingAddress?.state
                      )}
                    </td>
                    <td className="max-w-[9.5rem] px-3 py-2 align-middle text-xs">
                      <span
                        className="block truncate"
                        title={c.phone?.trim() ? c.phone : undefined}
                      >
                        {c.phone || "—"}
                      </span>
                    </td>
                    <td className="truncate px-3 py-2 align-middle text-xs">
                      {contactName ? `${contactName}${extra}` : "—"}
                    </td>
                    <td className="px-2 py-1.5 align-middle text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openGstLookup(c);
                        }}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-mid-green hover:bg-light-green/25"
                        title={
                          c.gstin
                            ? "Fetch / refresh GST details (confirm before save)"
                            : "Find GSTIN from PAN / name / address"
                        }
                      >
                        <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        {tableBusy ? (
          <p className="pointer-events-none absolute inset-x-0 bottom-20 top-32 flex items-center justify-center bg-white/50 text-sm font-medium text-mid-green backdrop-blur-[2px]">
            Loading…
          </p>
        ) : null}
      </div>

      {total > 0 || rangeLabel ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-light-green/20 px-3 py-2 pb-24 pr-3 sm:pr-44 text-xs text-mid-green">
          <p>
            {loading
              ? "Loading…"
              : rangeLabel
                ? `${rangeLabel.from}–${rangeLabel.to} of ${rangeLabel.total}`
                : `${from}–${to} of ${total}`}
          </p>
          {totalPages > 1 ? (
            <div className="flex gap-1.5">
              {listPage > 1 ? (
                <button
                  type="button"
                  onClick={() => goPage(listPage - 1)}
                  disabled={loading}
                  className="rounded-md border border-light-green/40 px-2.5 py-1 hover:bg-white/70 disabled:opacity-40"
                >
                  Previous
                </button>
              ) : null}
              {listPage < totalPages ? (
                <button
                  type="button"
                  onClick={() => goPage(listPage + 1)}
                  disabled={loading}
                  className="rounded-md border border-light-green/40 px-2.5 py-1 hover:bg-white/70 disabled:opacity-40"
                >
                  Next
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {detail ? (
        <MasterDetailDialog
          kind="client"
          title={(() => {
            const display = partyClientDisplay({
              legalName: detail.legalName,
              tradeName: detail.tradeName,
              gstinLegalName: detail.gstinLegalName,
              code: detail.code,
              sourceClientId: detail.sourceClientId,
            });
            return display.primary;
          })()}
          subtitle={(() => {
            const display = partyClientDisplay({
              legalName: detail.legalName,
              tradeName: detail.tradeName,
              gstinLegalName: detail.gstinLegalName,
              code: detail.code,
              sourceClientId: detail.sourceClientId,
            });
            const gstLine = detail.gstin || display.secondary;
            return [detail.sourceClientId || detail.code, gstLine].filter(Boolean).join(" · ");
          })()}
          badge={formatPartyTypeLabel(detail.clientTypeName) || undefined}
          loading={detailLoading}
          data={
            hasMasterFields(detail.masterData)
              ? prepareClientMasterDetailView(detail.masterData, detail)
              : clientMasterFallback(detail)
          }
          onClose={closeDetail}
          actions={
            <button
              type="button"
              onClick={() => openGstLookup(detail)}
              className="inline-flex items-center gap-1 rounded-lg border border-mid-green/40 px-3 py-1.5 text-sm text-mid-green hover:bg-mid-green/10"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
              {detail.gstin ? "GST lookup" : "Find GSTIN"}
            </button>
          }
        >
          <ClientRelatedWork
            key={detail.id}
            partyId={detail.id}
            legalName={detail.legalName}
          />
          <ClientContactsEditor
            partyId={detail.id}
            contacts={detail.contacts || []}
            onChange={(contacts) => {
              setDetail((d) => (d ? { ...d, contacts } : d));
              setClients((list) =>
                list.map((c) => (c.id === detail.id ? { ...c, contacts } : c))
              );
            }}
          />
        </MasterDetailDialog>
      ) : null}

      {modalOpen ? (
        <ClientOnboardDialog
          onClose={() => setModalOpen(false)}
          onSaved={(name) => {
            setModalOpen(false);
            setMessage(`Saved ${name}`);
            load();
          }}
        />
      ) : null}

      {gstLookup ? (
        <ClientGstLookupDialog
          seed={{
            partyId: gstLookup.id,
            legalName: gstLookup.legalName,
            tradeName: gstLookup.tradeName,
            gstin: gstLookup.gstin,
            pan: gstLookup.pan,
            addressLine1: gstLookup.billingAddress?.addressLine1,
            city: gstLookup.billingAddress?.city,
            state: gstLookup.billingAddress?.state,
            stateCode:
              gstLookup.billingAddress?.stateCode || gstLookup.placeOfSupplyCode,
            postalCode: gstLookup.billingAddress?.postalCode,
          }}
          onClose={() => setGstLookup(null)}
          onApplied={(name) => {
            const refreshed = gstLookup;
            setGstLookup(null);
            setMessage(`Updated ${name} from GST portal`);
            if (refreshed && detail?.id === refreshed.id) {
              void openDetail(refreshed);
            }
            load();
          }}
        />
      ) : null}
    </div>
  );
}
