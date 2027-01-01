"use client";

import Papa from "papaparse";
import { format } from "date-fns";
import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Plus, Search, X } from "lucide-react";
import {
  CAMPAIGN_TEMPLATE_HINT,
  renderCampaignPreview,
} from "@/lib/campaigns/template";
import {
  CAMPAIGN_DELIVERY_CHANNEL_LABEL,
  CAMPAIGN_STATUSES,
  CAMPAIGN_STATUS_LABELS,
} from "@/lib/campaigns/constants";
import {
  CAMPAIGN_MESSAGE_MAX_LENGTH,
  renderNewCampaignMessagePreview,
  validateCampaignMessage,
} from "@/lib/campaigns/campaign-message-validation";
import {
  campaignCsvColumnSpecLines,
  downloadCampaignSampleCsv,
} from "@/lib/campaigns/campaign-csv-sample";
import {
  mergeCampaignDetailAfterSave,
  normalizeCampaignDetailFromApi,
  type CampaignDetailRecord,
} from "@/lib/campaigns/campaign-detail";
import { newCampaignPostScheduledAt } from "@/lib/campaigns/campaign-scheduled-at";
import {
  canDeleteCampaign,
  canEditCampaignRecipients,
  campaignRecipientsUpdateBodyValid,
} from "@/lib/campaigns/campaign-mutations";
import { ConfirmModal } from "@/components/telemarketing/confirm-modal";
import {
  isCampaignRowActivationKey,
  shouldIgnoreCampaignRowActivation,
} from "@/lib/campaigns/campaign-row";
import type { CampaignStatus } from "@prisma/client";
import {
  bulkRecipientPreviewLabel,
  type BulkCampaignRecipientMode,
} from "@/lib/campaigns/recipient-eligibility";
import {
  campaignsListEmptyStateMessage,
  campaignsListFiltersActive,
} from "@/lib/campaigns/list-empty";
import {
  buildCampaignListCommittedSearch,
  campaignListStatusUrlNeedsNormalize,
  campaignsListUrlPath,
  mergeCampaignListUrlParams,
  parseCampaignListStatusParam,
  parseCampaignListUrlState,
  patchCampaignListStatusParam,
  replaceCampaignListHistory,
} from "@/lib/campaigns/list-url";
import { canonicalListSearch } from "@/lib/list-search-params-sync";
import {
  type ListUrlEchoGuardRef,
  useListSearchParamsSync,
} from "@/lib/use-list-search-params-sync";
import {
  formatDatetimeLocalMin,
  newCampaignCanLaunch,
  newCampaignCanSaveDraft,
  newCampaignCanSchedule,
  newCampaignFieldErrors,
  type NewCampaignTouched,
} from "@/lib/campaigns/new-campaign-validation";
import {
  CAMPAIGN_NAME_MAX_LENGTH,
  truncateCampaignNameInput,
} from "@/lib/campaigns/campaign-name";
import { useToast } from "@/components/app-toast";
import {
  dialogBackdropDismissProps,
  useDismissOnEscape,
} from "@/lib/dialog-dismiss";

type CampaignRow = {
  id: string;
  name: string;
  status: CampaignStatus;
  launchMode: string;
  scheduledAt: string | null;
  launchedAt: string | null;
  messageBody: string;
  totalRecipients: number;
  queuedCount: number;
  deliveredCount: number;
  failedCount: number;
  pendingCount: number;
  replyCount: number;
  updatedAt: string;
};

const fieldClass =
  "h-9 rounded-full border-0 bg-dark-secondary/[0.05] px-3 text-[13px] text-dark-primary outline-none focus:bg-white focus:ring-1 focus:ring-mid-green/30";

export function CampaignsWorkbench() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [items, setItems] = useState<CampaignRow[]>([]);
  const [summary, setSummary] = useState({
    totalCampaigns: 0,
    totalRecipients: 0,
    delivered: 0,
    replies: 0,
  });
  const [q, setQ] = useState(() => searchParams.get("q") || "");
  const [status, setStatus] = useState(() =>
    parseCampaignListStatusParam(searchParams.get("status"))
  );
  const qRef = useRef(q);
  const statusRef = useRef(status);
  qRef.current = q;
  statusRef.current = status;

  const [drawerId, setDrawerId] = useState<string | null>(
    () => (searchParams.get("id") ?? "").trim() || null
  );
  const drawerIdRef = useRef(drawerId);
  drawerIdRef.current = drawerId;

  const searchString = searchParams.toString();
  const listUrlEchoGuardRef = useRef<ListUrlEchoGuardRef["current"]>(null);

  const noteListUrlWrite = useListSearchParamsSync<
    ReturnType<typeof parseCampaignListUrlState>
  >({
    searchParams,
    parseFromUrl: parseCampaignListUrlState,
    applyFromUrl: useCallback((parsed) => {
      setQ(parsed.q);
      setStatus(parsed.status);
      setDrawerId(parsed.campaignId);
    }, []),
    buildCommittedSearch: useCallback(
      () =>
        buildCampaignListCommittedSearch({
          q: qRef.current,
          status: statusRef.current,
          campaignId: drawerIdRef.current,
        }),
      []
    ),
    isQueryDebounceActive: useCallback(() => false, []),
    listUrlEchoGuardRef,
  });

  useEffect(() => {
    if (listUrlEchoGuardRef.current?.() === "apply_external") return;
    const params = mergeCampaignListUrlParams(new URLSearchParams(searchString), {
      q,
      status,
      campaignId: drawerId,
    });
    const committed = canonicalListSearch(params.toString());
    const incoming = canonicalListSearch(searchString);
    if (committed === incoming) return;
    noteListUrlWrite(params);
    startTransition(() => {
      router.replace(campaignsListUrlPath(params));
    });
  }, [q, status, drawerId, searchString, noteListUrlWrite, router]);

  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<CampaignDetailRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createSaving, setCreateSaving] = useState(false);
  const [launchConfirm, setLaunchConfirm] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    name: "",
    messageBody: "Hi {{name}}, thanks for connecting with {{company}}.",
    launchMode: "INSTANT" as "INSTANT" | "SCHEDULED",
    scheduledAt: "",
    recipientMode: "TELEMARKETING" as "TELEMARKETING" | "LEADS" | "CSV",
    csvRows: [] as Record<string, string>[],
    csvHeaders: [] as string[],
    phoneColumn: "",
  });

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (status !== "ALL") p.set("status", status);
    return p.toString();
  }, [q, status]);

  const filtersActive = useMemo(
    () => campaignsListFiltersActive(q, status),
    [q, status]
  );

  const clearFilters = useCallback(() => {
    setQ("");
    setStatus("ALL");
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/campaigns?${queryString}`);
      const data = await res.json();
      setItems(data.items || []);
      setSummary(data.summary || summary);
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- summary defaults are static
  }, [queryString]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const rawStatus = searchParams.get("status");
    if (!campaignListStatusUrlNeedsNormalize(rawStatus)) return;
    const params = new URLSearchParams(searchParams.toString());
    patchCampaignListStatusParam(params, parseCampaignListStatusParam(rawStatus));
    noteListUrlWrite(params);
    router.replace(campaignsListUrlPath(params));
  }, [router, searchParams, noteListUrlWrite]);

  const replaceCampaignListUrl = useCallback(
    (params: URLSearchParams) => {
      noteListUrlWrite(params);
      startTransition(() => {
        router.replace(campaignsListUrlPath(params), { scroll: false });
      });
    },
    [noteListUrlWrite, router]
  );

  const openCampaignDrawer = useCallback(
    (id: string) => {
      setDrawerId(id);
      const params = mergeCampaignListUrlParams(
        new URLSearchParams(searchParams.toString()),
        { q: qRef.current, status: statusRef.current, campaignId: id }
      );
      replaceCampaignListUrl(params);
    },
    [replaceCampaignListUrl, searchParams]
  );

  const closeCampaignDrawer = useCallback(() => {
    const params = mergeCampaignListUrlParams(
      new URLSearchParams(searchParams.toString()),
      { q: qRef.current, status: statusRef.current, campaignId: null }
    );
    replaceCampaignListHistory(params);
    noteListUrlWrite(params);
    setDrawerId(null);
    startTransition(() => {
      router.replace(campaignsListUrlPath(params), { scroll: false });
    });
  }, [noteListUrlWrite, router, searchParams]);

  useEffect(() => {
    if (!drawerId) return;
    let cancelled = false;
    setDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    void (async () => {
      try {
        const res = await fetch(`/api/campaigns/${drawerId}`);
        const data = (await res.json()) as {
          campaign?: Record<string, unknown>;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setDetailError(
            typeof data.error === "string" ? data.error : "Could not load campaign"
          );
          return;
        }
        if (!data.campaign) {
          setDetailError("Campaign not found");
          return;
        }
        setDetail(normalizeCampaignDetailFromApi(data.campaign));
      } catch {
        if (!cancelled) setDetailError("Could not load campaign");
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [drawerId]);

  const saveCampaignEdits = useCallback(
    async (patch: { name: string; messageBody: string }) => {
      if (!detail?.id) return false;
      const res = await fetch(`/api/campaigns/${detail.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { campaign?: Record<string, unknown>; error?: string };
      if (!res.ok || !data.campaign) {
        setDetailError(
          typeof data.error === "string" ? data.error : "Could not save changes"
        );
        return false;
      }
      setDetail((prev) =>
        mergeCampaignDetailAfterSave(
          prev,
          normalizeCampaignDetailFromApi(data.campaign!)
        )
      );
      setDetailError(null);
      void refresh();
      return true;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh is stable enough for save hook
    [detail?.id]
  );

  const deleteCampaign = useCallback(async () => {
    if (!detail?.id || !canDeleteCampaign(detail.status)) return false;
    const res = await fetch(`/api/campaigns/${detail.id}`, { method: "DELETE" });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setDetailError(
        typeof data.error === "string" ? data.error : "Could not delete campaign"
      );
      return false;
    }
    setDrawerId(null);
    const params = mergeCampaignListUrlParams(
      new URLSearchParams(searchParams.toString()),
      { q: qRef.current, status: statusRef.current, campaignId: null }
    );
    replaceCampaignListUrl(params);
    void refresh();
    return true;
  }, [detail, refresh, replaceCampaignListUrl, searchParams]);

  const updateCampaignRecipients = useCallback(
    async (body: Record<string, unknown>) => {
      if (!detail?.id || !canEditCampaignRecipients(detail.status)) return null;
      const res = await fetch(`/api/campaigns/${detail.id}/recipients`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setDetailError(
          typeof data.error === "string" ? data.error : "Could not update recipients"
        );
        return null;
      }
      const detailRes = await fetch(`/api/campaigns/${detail.id}`);
      const detailData = (await detailRes.json()) as {
        campaign?: Record<string, unknown>;
        error?: string;
      };
      if (!detailRes.ok || !detailData.campaign) {
        setDetailError("Recipients updated but campaign could not be reloaded");
        void refresh();
        return null;
      }
      const normalized = normalizeCampaignDetailFromApi(detailData.campaign);
      setDetail(normalized);
      setDetailError(null);
      void refresh();
      return normalized;
    },
  [detail, refresh]
  );

  async function saveCampaign(andLaunch: boolean) {
    setCreateSaving(true);
    try {
    const res = await fetch("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: draft.name,
        messageBody: draft.messageBody,
        launchMode: draft.launchMode,
        scheduledAt: newCampaignPostScheduledAt(draft.launchMode, draft.scheduledAt),
        recipientMode: draft.recipientMode,
        saveAsScheduled: draft.launchMode === "SCHEDULED" && !andLaunch,
      }),
    });
    const data = await res.json();
    const campaignId = data.campaign?.id as string;
    if (!campaignId) {
      return;
    }

    const recipientBody: Record<string, unknown> = { mode: draft.recipientMode };
    if (draft.recipientMode === "CSV" && draft.csvRows.length) {
      recipientBody.rows = draft.csvRows;
      recipientBody.mapping = {
        phone: draft.phoneColumn,
        name: draft.csvHeaders.find((h) => /name/i.test(h)),
        company: draft.csvHeaders.find((h) => /company/i.test(h)),
        email: draft.csvHeaders.find((h) => /email/i.test(h)),
      };
    }

    await fetch(`/api/campaigns/${campaignId}/recipients`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(recipientBody),
    });

    setCreateOpen(false);
    if (andLaunch) {
      setLaunchConfirm(campaignId);
    } else {
      void refresh();
    }
    } finally {
      setCreateSaving(false);
    }
  }

  async function launchCampaign(id: string) {
    await fetch(`/api/campaigns/${id}/launch`, { method: "POST" });
    setLaunchConfirm(null);
    closeCampaignDrawer();
    void refresh();
  }

  function onCsvFile(file: File) {
    void file.text().then((text) => {
      const parsed = Papa.parse<Record<string, string>>(text, {
        header: true,
        skipEmptyLines: true,
      });
      const headers = parsed.meta.fields?.filter(Boolean) as string[] | undefined;
      setDraft((d) => ({
        ...d,
        csvRows: parsed.data,
        csvHeaders: headers || [],
        phoneColumn: headers?.find((h) => /phone|mobile/i.test(h)) || headers?.[0] || "",
        recipientMode: "CSV",
      }));
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>No messaging provider is connected.</strong> Launches use a placeholder channel
            and mark recipients as queued (no provider connected).
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-dark-primary">Campaigns</h1>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-mid-green px-3 py-2 text-sm font-medium text-white"
        >
          <Plus className="h-4 w-4" /> New campaign
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total campaigns", value: summary.totalCampaigns },
          { label: "Total recipients", value: summary.totalRecipients },
          { label: "Delivered / queued", value: summary.delivered },
          { label: "Replies", value: summary.replies },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-dark-primary/8 bg-white p-4"
          >
            <p className="text-xs text-mid-green">{card.label}</p>
            <p className="text-2xl font-semibold text-dark-primary">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-dark-primary/8 bg-white p-4">
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-[12rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mid-green/60" />
            <input
              type="search"
              className={`${fieldClass} w-full pl-9`}
              placeholder="Search campaigns"
              aria-label="Search campaigns"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <select
            className={fieldClass}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="ALL">All statuses</option>
            {CAMPAIGN_STATUSES.map((s) => (
              <option key={s} value={s}>
                {CAMPAIGN_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-2xl border border-dark-primary/8 bg-white">
        <table className="w-full min-w-[800px] text-left text-sm">
          <thead className="sticky top-0 bg-dark-secondary/[0.04] text-xs text-mid-green">
            <tr>
              <th className="px-3 py-2">Campaign</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Launch</th>
              <th className="px-3 py-2">Recipients</th>
              <th className="px-3 py-2">Queued</th>
              <th className="px-3 py-2">Failed</th>
              <th className="px-3 py-2">Replies</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-mid-green">
                  Loading…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-mid-green">
                  <p>{campaignsListEmptyStateMessage(filtersActive)}</p>
                  {filtersActive ? (
                    <button
                      type="button"
                      className="mt-2 text-sm font-medium text-mid-green hover:underline"
                      onClick={clearFilters}
                    >
                      Clear filters
                    </button>
                  ) : null}
                </td>
              </tr>
            ) : (
              items.map((row) => (
                <tr
                  key={row.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Open campaign ${row.name}`}
                  aria-current={drawerId === row.id ? "true" : undefined}
                  className="cursor-pointer border-t border-dark-primary/6 hover:bg-dark-secondary/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-mid-green/60"
                  onClick={(e) => {
                    if (shouldIgnoreCampaignRowActivation(e.target)) return;
                    openCampaignDrawer(row.id);
                  }}
                  onKeyDown={(e) => {
                    if (!isCampaignRowActivationKey(e.key)) return;
                    e.preventDefault();
                    if (shouldIgnoreCampaignRowActivation(e.target)) return;
                    openCampaignDrawer(row.id);
                  }}
                >
                  <td className="px-3 py-2 font-medium text-dark-primary">{row.name}</td>
                  <td className="px-3 py-2">
                    <StatusPill status={row.status} />
                  </td>
                  <td className="px-3 py-2 text-xs text-mid-green">
                    {row.launchedAt
                      ? format(new Date(row.launchedAt), "d MMM yyyy, h:mm a")
                      : row.scheduledAt
                        ? `Scheduled ${format(new Date(row.scheduledAt), "d MMM yyyy, h:mm a")}`
                        : "—"}
                  </td>
                  <td className="px-3 py-2">{row.totalRecipients}</td>
                  <td className="px-3 py-2">{row.queuedCount}</td>
                  <td className="px-3 py-2 text-rose-700">{row.failedCount}</td>
                  <td className="px-3 py-2">{row.replyCount}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {drawerId ? (
        <CampaignDrawer
          campaign={detail?.id === drawerId ? detail : null}
          loading={detailLoading}
          error={detailError}
          onClose={closeCampaignDrawer}
          onLaunch={() => {
            if (detail?.id === drawerId) setLaunchConfirm(detail.id);
          }}
          onSave={saveCampaignEdits}
          onDelete={deleteCampaign}
          onUpdateRecipients={updateCampaignRecipients}
        />
      ) : null}

      {createOpen ? (
        <CreateCampaignDrawer
          draft={draft}
          setDraft={setDraft}
          saving={createSaving}
          onClose={() => setCreateOpen(false)}
          onCsvFile={onCsvFile}
          onSave={(launch) => void saveCampaign(launch)}
        />
      ) : null}

      {launchConfirm ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-dark-primary/45 p-4">
          <div className="w-full max-w-md rounded-2xl bg-background p-5 shadow-xl">
            <h3 className="text-lg font-semibold text-dark-primary">Launch campaign?</h3>
            <p className="mt-2 text-sm text-mid-green">
              Messages will not be sent to WhatsApp. Recipients will be recorded as queued (no
              provider connected).
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLaunchConfirm(null)}
                className="px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void launchCampaign(launchConfirm)}
                className="rounded-full bg-mid-green px-4 py-2 text-sm font-medium text-white"
              >
                Launch
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StatusPill({ status }: { status: CampaignStatus }) {
  const tone =
    status === "COMPLETED"
      ? "bg-emerald-100 text-emerald-800"
      : status === "FAILED"
        ? "bg-rose-100 text-rose-800"
        : status === "RUNNING"
          ? "bg-sky-100 text-sky-800"
          : "bg-dark-secondary/10 text-mid-green";
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${tone}`}>
      {CAMPAIGN_STATUS_LABELS[status]}
    </span>
  );
}

const RECIPIENT_MODE_LABELS: Record<string, string> = {
  TELEMARKETING: "Telemarketing contacts",
  LEADS: "Leads",
  CSV: "CSV upload",
};

type CampaignRecipientMode = "TELEMARKETING" | "LEADS" | "CSV";

function CampaignCsvUploadPanel({
  rowCount,
  error,
  onFileSelect,
  onFileAreaClick,
}: {
  rowCount: number;
  error: string | null;
  onFileSelect: (file: File) => void;
  onFileAreaClick?: () => void;
}) {
  return (
    <div className="mt-2 space-y-2">
      <div className="rounded-lg bg-dark-secondary/[0.04] px-3 py-2 text-[11px] text-mid-green">
        {campaignCsvColumnSpecLines().map((line) => (
          <p key={line}>{line}</p>
        ))}
        <button
          type="button"
          className="mt-2 font-medium text-dark-primary underline underline-offset-2"
          onClick={() => downloadCampaignSampleCsv()}
        >
          Download sample CSV
        </button>
      </div>
      <label className="flex cursor-pointer flex-col rounded-xl border border-dashed border-dark-primary/20 px-4 py-4 text-center text-xs text-mid-green">
        Upload CSV
        <input
          type="file"
          accept=".csv"
          className="hidden"
          onClick={onFileAreaClick}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFileSelect(f);
          }}
        />
        {rowCount > 0 ? (
          <span className="mt-2 text-dark-primary">{rowCount} rows loaded</span>
        ) : null}
      </label>
      {error ? <p className="text-[11px] text-red-600">{error}</p> : null}
    </div>
  );
}

function CampaignRecipientEditor({
  recipientMode,
  setRecipientMode,
  csvRows,
  recipientTouched,
  setRecipientTouched,
  onCsvFile,
  recipientPreviewText,
  recipientsBusy,
  recipientsValid,
  onUpdate,
}: {
  recipientMode: CampaignRecipientMode;
  setRecipientMode: (mode: CampaignRecipientMode) => void;
  csvRows: Record<string, string>[];
  recipientTouched: boolean;
  setRecipientTouched: (touched: boolean) => void;
  onCsvFile: (file: File) => void;
  recipientPreviewText: string | null;
  recipientsBusy: boolean;
  recipientsValid: boolean;
  onUpdate: () => void;
}) {
  const csvError =
    recipientTouched && recipientMode === "CSV" && csvRows.length === 0
      ? "Upload a CSV with recipient phone numbers"
      : null;

  return (
    <div className="mb-4 rounded-xl border border-dark-primary/10 bg-dark-secondary/[0.03] p-3 text-sm">
      <p className="text-xs font-medium uppercase text-mid-green">Update recipients</p>
      <p className="mt-1 text-xs text-mid-green">
        Replaces the current recipient list. Messages are not sent until you launch.
      </p>
      <label className="mt-3 block text-xs text-mid-green">
        Audience source
        <select
          className={`${fieldClass} mt-1 w-full`}
          value={recipientMode}
          onChange={(e) => {
            const mode = e.target.value as CampaignRecipientMode;
            setRecipientMode(mode);
            if (mode === "CSV") setRecipientTouched(true);
          }}
        >
          <option value="TELEMARKETING">Telemarketing contacts</option>
          <option value="LEADS">Leads</option>
          <option value="CSV">CSV upload</option>
        </select>
      </label>
      {recipientMode === "CSV" ? (
        <CampaignCsvUploadPanel
          rowCount={csvRows.length}
          error={csvError}
          onFileAreaClick={() => setRecipientTouched(true)}
          onFileSelect={(f) => {
            setRecipientTouched(true);
            onCsvFile(f);
          }}
        />
      ) : recipientPreviewText ? (
        <p className="mt-2 text-xs text-mid-green" aria-live="polite">
          {recipientPreviewText}
        </p>
      ) : null}
      <button
        type="button"
        disabled={recipientsBusy || !recipientsValid}
        onClick={onUpdate}
        className="mt-3 w-full rounded-full border border-dark-primary/15 py-2 text-sm font-medium disabled:opacity-50"
      >
        {recipientsBusy ? "Updating…" : "Update recipients"}
      </button>
    </div>
  );
}

function CampaignDrawer({
  campaign,
  loading,
  error,
  onClose,
  onLaunch,
  onSave,
  onDelete,
  onUpdateRecipients,
}: {
  campaign: CampaignDetailRecord | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onLaunch: () => void;
  onSave: (patch: { name: string; messageBody: string }) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
  onUpdateRecipients: (
    body: Record<string, unknown>
  ) => Promise<CampaignDetailRecord | null>;
}) {
  const canEdit = campaign
    ? ["DRAFT", "SCHEDULED", "PAUSED"].includes(campaign.status)
    : false;
  const canLaunch = canEdit;
  const canDelete = campaign ? canDeleteCampaign(campaign.status) : false;
  const canEditRecipients = campaign
    ? canEditCampaignRecipients(campaign.status)
    : false;
  const [editName, setEditName] = useState(campaign?.name ?? "");
  const [editMessage, setEditMessage] = useState(campaign?.messageBody ?? "");
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [recipientsBusy, setRecipientsBusy] = useState(false);
  const [recipientMode, setRecipientMode] = useState<CampaignRecipientMode>("TELEMARKETING");
  const [csvRows, setCsvRows] = useState<Record<string, string>[]>([]);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [phoneColumn, setPhoneColumn] = useState("");
  const [recipientTouched, setRecipientTouched] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!campaign) return;
    setSaveNotice(null);
    setEditName(campaign.name);
    setEditMessage(campaign.messageBody);
    const mode = campaign.recipientMode as CampaignRecipientMode;
    if (mode === "TELEMARKETING" || mode === "LEADS" || mode === "CSV") {
      setRecipientMode(mode);
    }
    setCsvRows([]);
    setCsvHeaders([]);
    setPhoneColumn("");
    setRecipientTouched(false);
  }, [campaign]);

  const bulkMode: BulkCampaignRecipientMode | null =
    recipientMode === "CSV" ? null : recipientMode;
  const [recipientPreviewCount, setRecipientPreviewCount] = useState<number | null>(
    null
  );
  const [recipientPreviewLoading, setRecipientPreviewLoading] = useState(false);

  useEffect(() => {
    if (!canEditRecipients || !bulkMode) {
      setRecipientPreviewCount(null);
      setRecipientPreviewLoading(false);
      return;
    }
    let cancelled = false;
    setRecipientPreviewLoading(true);
    setRecipientPreviewCount(null);
    void (async () => {
      try {
        const res = await fetch(
          `/api/campaigns/recipient-preview-count?mode=${encodeURIComponent(bulkMode)}`
        );
        const data = (await res.json()) as { count?: number };
        if (cancelled) return;
        if (res.ok && typeof data.count === "number") {
          setRecipientPreviewCount(data.count);
        }
      } finally {
        if (!cancelled) setRecipientPreviewLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bulkMode, canEditRecipients]);

  const recipientPreviewText =
    canEditRecipients && bulkMode != null
      ? bulkRecipientPreviewLabel(
          bulkMode,
          recipientPreviewCount,
          recipientPreviewLoading
        )
      : null;

  const recipientsValid = campaignRecipientsUpdateBodyValid({
    recipientMode,
    csvRowCount: csvRows.length,
  });

  function onRecipientCsvFile(file: File) {
    void file.text().then((text) => {
      const parsed = Papa.parse<Record<string, string>>(text, {
        header: true,
        skipEmptyLines: true,
      });
      const headers = parsed.meta.fields?.filter(Boolean) as string[] | undefined;
      setCsvRows(parsed.data);
      setCsvHeaders(headers || []);
      setPhoneColumn(
        headers?.find((h) => /phone|mobile/i.test(h)) || headers?.[0] || ""
      );
      setRecipientMode("CSV");
      setRecipientTouched(true);
    });
  }

  async function handleUpdateRecipients() {
    if (!campaign || !canEditRecipients) return;
    setRecipientTouched(true);
    if (!recipientsValid) return;
    const body: Record<string, unknown> = { mode: recipientMode };
    if (recipientMode === "CSV" && csvRows.length) {
      body.rows = csvRows;
      body.mapping = {
        phone: phoneColumn,
        name: csvHeaders.find((h) => /name/i.test(h)),
        company: csvHeaders.find((h) => /company/i.test(h)),
        email: csvHeaders.find((h) => /email/i.test(h)),
      };
    }
    setRecipientsBusy(true);
    try {
      await onUpdateRecipients(body);
    } finally {
      setRecipientsBusy(false);
    }
  }

  async function handleConfirmDelete() {
    setDeleteBusy(true);
    try {
      const ok = await onDelete();
      if (ok) setDeleteConfirmOpen(false);
    } finally {
      setDeleteBusy(false);
    }
  }

  const previewRecipient = campaign?.recipients[0];
  const messageForPreview = canEdit ? editMessage : campaign?.messageBody ?? "";
  const preview = renderCampaignPreview(messageForPreview, previewRecipient);
  const editMessageValidation = useMemo(
    () => validateCampaignMessage(editMessage),
    [editMessage]
  );
  const launchBlockedReason = !editName.trim()
    ? "Campaign name is required"
    : !editMessageValidation.canSave
      ? editMessageValidation.lengthError ||
        editMessageValidation.unknownVariableErrors[0] ||
        "Message is required"
      : null;
  const canLaunchDraft = launchBlockedReason == null;

  async function handleSave() {
    if (!canEdit || !campaign) return;
    setSaveNotice(null);
    setSaving(true);
    try {
      const ok = await onSave({
        name: editName.trim(),
        messageBody: editMessage.trim(),
      });
      if (ok) {
        setSaveNotice("Changes saved.");
        toast("Campaign changes saved.");
      } else {
        toast("Could not save campaign changes.", "error");
      }
    } finally {
      setSaving(false);
    }
  }

  const dismissBlocked = saving || recipientsBusy || deleteBusy;
  const dismiss = dismissBlocked ? () => {} : onClose;
  useDismissOnEscape(!dismissBlocked, onClose);

  return (
    <div className="fixed inset-0 z-[80] flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-dark-primary/35"
        aria-label="Close campaign panel"
        disabled={dismissBlocked}
        {...dialogBackdropDismissProps(dismiss)}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="campaign-detail-title"
        className="relative flex h-full w-full max-w-xl flex-col bg-background shadow-[-12px_0_40px_rgba(11,43,38,0.18)]"
      >
        <h2 id="campaign-detail-title" className="sr-only">
          {loading && !campaign
            ? "Loading campaign…"
            : campaign?.name || "Campaign details"}
        </h2>
        <div className="flex items-start justify-between border-b border-dark-primary/8 px-5 py-4">
          <div className="min-w-0 flex-1 pr-3">
            {loading && !campaign ? (
              <p className="text-lg font-semibold text-dark-primary">
                Loading campaign…
              </p>
            ) : campaign ? (
              <>
                {canEdit ? (
                  <>
                    <input
                      className={`${fieldClass} w-full text-lg font-semibold`}
                      value={editName}
                      maxLength={CAMPAIGN_NAME_MAX_LENGTH}
                      onChange={(e) => {
                        setSaveNotice(null);
                        setEditName(truncateCampaignNameInput(e.target.value));
                      }}
                      aria-label="Campaign name"
                    />
                    <p className="mt-0.5 text-[11px] text-mid-green">
                      {editName.length}/{CAMPAIGN_NAME_MAX_LENGTH}
                    </p>
                  </>
                ) : (
                  <h2 className="text-lg font-semibold text-dark-primary">
                    {campaign.name}
                  </h2>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-mid-green">
                  <StatusPill status={campaign.status} />
                  <span>
                    Audience source:{" "}
                    {RECIPIENT_MODE_LABELS[campaign.recipientMode] ??
                      campaign.recipientMode}
                  </span>
                  <span>Channel: {CAMPAIGN_DELIVERY_CHANNEL_LABEL}</span>
                </div>
              </>
            ) : (
              <h2 className="text-lg font-semibold text-dark-primary">Campaign</h2>
            )}
          </div>
          <button
            type="button"
            aria-label="Close"
            disabled={dismissBlocked}
            onClick={dismiss}
          >
            <X className="h-5 w-5 text-mid-green" />
          </button>
        </div>
        {error ? (
          <p className="border-b border-rose-200 bg-rose-50 px-5 py-2 text-sm text-rose-800">
            {error}
          </p>
        ) : null}
        {campaign ? (
          <>
            <div className="grid grid-cols-3 gap-2 border-b border-dark-primary/8 px-5 py-3 text-center text-xs">
              {[
                ["Pending", campaign.pendingCount],
                ["Queued", campaign.queuedCount],
                ["Failed", campaign.failedCount],
              ].map(([label, val]) => (
                <div key={label as string}>
                  <p className="text-mid-green">{label as string}</p>
                  <p className="text-lg font-semibold text-dark-primary">{val as number}</p>
                </div>
              ))}
            </div>
            {canLaunch ? (
              <div className="flex flex-col gap-2 border-b border-dark-primary/8 px-5 py-3">
                {canEdit ? (
                  <>
                    <button
                      type="button"
                      disabled={saving || !editName.trim() || !editMessage.trim()}
                      onClick={() => void handleSave()}
                      className="w-full rounded-full border border-dark-primary/15 py-2 text-sm font-medium disabled:opacity-50"
                    >
                      {saving ? "Saving…" : "Save changes"}
                    </button>
                    {saveNotice ? (
                      <p
                        className="text-center text-xs text-emerald-800"
                        role="status"
                        aria-live="polite"
                      >
                        {saveNotice}
                      </p>
                    ) : null}
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={onLaunch}
                  disabled={!canLaunchDraft}
                  title={launchBlockedReason ?? undefined}
                  className="w-full rounded-full bg-mid-green py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Launch campaign
                </button>
                {launchBlockedReason ? (
                  <p className="text-center text-xs text-mid-green" role="status">
                    {launchBlockedReason}
                  </p>
                ) : null}
                {canDelete ? (
                  <button
                    type="button"
                    disabled={deleteBusy}
                    onClick={() => setDeleteConfirmOpen(true)}
                    className="w-full rounded-full border border-rose-200 py-2 text-sm font-medium text-rose-800 disabled:opacity-50"
                  >
                    Delete draft
                  </button>
                ) : null}
              </div>
            ) : null}
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              {canEditRecipients ? (
                <CampaignRecipientEditor
                  recipientMode={recipientMode}
                  setRecipientMode={setRecipientMode}
                  csvRows={csvRows}
                  recipientTouched={recipientTouched}
                  setRecipientTouched={setRecipientTouched}
                  onCsvFile={onRecipientCsvFile}
                  recipientPreviewText={recipientPreviewText}
                  recipientsBusy={recipientsBusy}
                  recipientsValid={recipientsValid}
                  onUpdate={() => void handleUpdateRecipients()}
                />
              ) : null}
              <p className="text-xs font-medium uppercase text-mid-green">Recipients</p>
              <table className="mt-2 w-full text-left text-xs">
                <thead>
                  <tr className="text-mid-green">
                    <th className="pb-1">Phone</th>
                    <th className="pb-1">Status</th>
                    <th className="pb-1">Skip reason</th>
                  </tr>
                </thead>
                <tbody>
                  {campaign.recipients.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-3 text-mid-green">
                        No recipients yet.
                      </td>
                    </tr>
                  ) : (
                    campaign.recipients.map((r) => (
                      <tr key={r.id} className="border-t border-dark-primary/6">
                        <td className="py-1.5">{r.phone}</td>
                        <td className="py-1.5">{r.status}</td>
                        <td className="py-1.5 text-mid-green">{r.skipReason || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <label
                htmlFor="campaign-detail-message"
                className="mt-4 block text-xs font-medium uppercase text-mid-green"
              >
                Message
              </label>
              {canEdit ? (
                <textarea
                  id="campaign-detail-message"
                  className="mt-1 w-full rounded-xl border border-dark-primary/10 p-3 text-sm"
                  rows={4}
                  value={editMessage}
                  onChange={(e) => {
                    setSaveNotice(null);
                    setEditMessage(e.target.value);
                  }}
                  aria-label="Campaign message"
                />
              ) : null}
              <p className="mt-4 text-xs font-medium uppercase text-mid-green">
                Message preview
                {preview.isSample ? (
                  <span className="ml-2 font-normal normal-case text-mid-green/80">
                    Sample preview
                  </span>
                ) : null}
              </p>
              <pre className="mt-1 whitespace-pre-wrap rounded-lg bg-dark-secondary/[0.06] p-3 text-xs text-dark-primary">
                {preview.text}
              </pre>
            </div>
          </>
        ) : loading ? (
          <div className="flex flex-1 items-center justify-center px-5 py-12 text-sm text-mid-green">
            Loading campaign details…
          </div>
        ) : null}
      </aside>
      <ConfirmModal
        open={deleteConfirmOpen}
        title="Delete draft campaign?"
        description={
          campaign
            ? `Permanently delete “${campaign.name}”? This cannot be undone.`
            : "Permanently delete this draft? This cannot be undone."
        }
        confirmLabel="Delete"
        tone="danger"
        busy={deleteBusy}
        onClose={() => {
          if (!deleteBusy) setDeleteConfirmOpen(false);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

function CreateCampaignDrawer({
  draft,
  setDraft,
  saving,
  onClose,
  onCsvFile,
  onSave,
}: {
  saving: boolean;
  draft: {
    name: string;
    messageBody: string;
    launchMode: "INSTANT" | "SCHEDULED";
    scheduledAt: string;
    recipientMode: "TELEMARKETING" | "LEADS" | "CSV";
    csvRows: Record<string, string>[];
    csvHeaders: string[];
    phoneColumn: string;
  };
  setDraft: Dispatch<SetStateAction<typeof draft>>;
  onClose: () => void;
  onCsvFile: (f: File) => void;
  onSave: (launch: boolean) => void;
}) {
  const [touched, setTouched] = useState<NewCampaignTouched>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const validationDraft = useMemo(
    () => ({
      name: draft.name,
      launchMode: draft.launchMode,
      scheduledAt: draft.scheduledAt,
      recipientMode: draft.recipientMode,
      csvRowCount: draft.csvRows.length,
    }),
    [
      draft.name,
      draft.launchMode,
      draft.scheduledAt,
      draft.recipientMode,
      draft.csvRows.length,
    ]
  );

  const fieldErrors = useMemo(
    () =>
      newCampaignFieldErrors(validationDraft, { touched, submitAttempted }),
    [validationDraft, touched, submitAttempted]
  );

  const [messageTouched, setMessageTouched] = useState(false);

  const messageValidation = useMemo(
    () => validateCampaignMessage(draft.messageBody),
    [draft.messageBody]
  );
  const newCampaignPreview = useMemo(
    () => renderNewCampaignMessagePreview(draft.messageBody),
    [draft.messageBody]
  );

  const showMessageErrors = submitAttempted || messageTouched;
  const messageBlocking =
    !messageValidation.canSave &&
    (showMessageErrors || draft.messageBody.length > CAMPAIGN_MESSAGE_MAX_LENGTH);

  const canSaveDraft =
    newCampaignCanSaveDraft(validationDraft) && messageValidation.canSave;
  const canLaunchNow =
    newCampaignCanLaunch(validationDraft) && messageValidation.canSave;
  const canSchedule =
    newCampaignCanSchedule(validationDraft) && messageValidation.canSave;

  function attemptSave(launch: boolean) {
    setSubmitAttempted(true);
    const errors = newCampaignFieldErrors(validationDraft, {
      touched,
      submitAttempted: true,
    });
    if (Object.keys(errors).length > 0) return;
    if (!messageValidation.canSave) return;
    if (launch) {
      if (draft.launchMode === "INSTANT" && !canLaunchNow) return;
      if (draft.launchMode === "SCHEDULED" && !canSchedule) return;
    } else if (!canSaveDraft) {
      return;
    }
    onSave(launch);
  }

  const bulkMode: BulkCampaignRecipientMode | null =
    draft.recipientMode === "CSV" ? null : draft.recipientMode;
  const [recipientPreviewCount, setRecipientPreviewCount] = useState<number | null>(
    null
  );
  const [recipientPreviewLoading, setRecipientPreviewLoading] = useState(false);

  useEffect(() => {
    if (!bulkMode) {
      setRecipientPreviewCount(null);
      setRecipientPreviewLoading(false);
      return;
    }
    let cancelled = false;
    setRecipientPreviewLoading(true);
    setRecipientPreviewCount(null);
    void (async () => {
      try {
        const res = await fetch(
          `/api/campaigns/recipient-preview-count?mode=${encodeURIComponent(bulkMode)}`
        );
        const data = (await res.json()) as { count?: number };
        if (cancelled) return;
        if (res.ok && typeof data.count === "number") {
          setRecipientPreviewCount(data.count);
        }
      } finally {
        if (!cancelled) setRecipientPreviewLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bulkMode]);

  const recipientPreviewText =
    bulkMode != null
      ? bulkRecipientPreviewLabel(
          bulkMode,
          recipientPreviewCount,
          recipientPreviewLoading
        )
      : null;

  const dismiss = saving ? () => {} : onClose;
  useDismissOnEscape(!saving, onClose);

  return (
    <div className="fixed inset-0 z-[80] flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-dark-primary/35"
        aria-label="Close new campaign panel"
        disabled={saving}
        {...dialogBackdropDismissProps(dismiss)}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-campaign-title"
        className="relative flex h-full w-full max-w-lg flex-col bg-background shadow-[-12px_0_40px_rgba(11,43,38,0.18)]"
      >
        <div className="flex items-center justify-between border-b border-dark-primary/8 px-5 py-4">
          <h2 id="new-campaign-title" className="text-lg font-semibold text-dark-primary">
            New campaign
          </h2>
          <button
            type="button"
            aria-label="Close"
            disabled={saving}
            onClick={dismiss}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4 text-sm">
          <LaunchModeToggle
            mode={draft.launchMode}
            onChange={(m) =>
              setDraft((d) => ({
                ...d,
                launchMode: m,
                scheduledAt: m === "INSTANT" ? "" : d.scheduledAt,
              }))
            }
          />
          <label className="block text-xs text-mid-green">
            Campaign name
            <input
              className={`${fieldClass} mt-1 w-full${
                fieldErrors.name ? " ring-1 ring-red-500/50" : ""
              }`}
              value={draft.name}
              maxLength={CAMPAIGN_NAME_MAX_LENGTH}
              onChange={(e) =>
                setDraft((d) => ({ ...d, name: truncateCampaignNameInput(e.target.value) }))
              }
              onBlur={() => setTouched((t) => ({ ...t, name: true }))}
              aria-invalid={Boolean(fieldErrors.name)}
            />
            <span className="mt-0.5 block text-[11px] text-mid-green">
              {draft.name.length}/{CAMPAIGN_NAME_MAX_LENGTH}
            </span>
            {fieldErrors.name ? (
              <span className="mt-1 block text-[11px] text-red-600">
                {fieldErrors.name}
              </span>
            ) : null}
          </label>
          {draft.launchMode === "SCHEDULED" ? (
            <label className="block text-xs text-mid-green">
              Scheduled time
              <input
                type="datetime-local"
                min={formatDatetimeLocalMin()}
                className={`${fieldClass} mt-1 w-full${
                  fieldErrors.scheduledAt ? " ring-1 ring-red-500/50" : ""
                }`}
                value={draft.scheduledAt}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, scheduledAt: e.target.value }))
                }
                onBlur={() => setTouched((t) => ({ ...t, scheduledAt: true }))}
                aria-invalid={Boolean(fieldErrors.scheduledAt)}
              />
              {fieldErrors.scheduledAt ? (
                <span className="mt-1 block text-[11px] text-red-600">
                  {fieldErrors.scheduledAt}
                </span>
              ) : null}
            </label>
          ) : null}
          <label className="block text-xs text-mid-green">
            Message / template
            <textarea
              className={`mt-1 w-full rounded-xl border border-dark-primary/10 p-3 text-sm${
                messageBlocking && messageValidation.lengthError
                  ? " ring-1 ring-red-500/50"
                  : ""
              }`}
              rows={4}
              value={draft.messageBody}
              maxLength={CAMPAIGN_MESSAGE_MAX_LENGTH + 1}
              onChange={(e) =>
                setDraft((d) => ({ ...d, messageBody: e.target.value }))
              }
              onBlur={() => setMessageTouched(true)}
              aria-invalid={Boolean(messageBlocking && messageValidation.lengthError)}
            />
            <span
              className={`mt-1 block text-[11px] tabular-nums${
                draft.messageBody.length > CAMPAIGN_MESSAGE_MAX_LENGTH
                  ? " text-red-600"
                  : " text-mid-green"
              }`}
            >
              {draft.messageBody.length.toLocaleString("en-IN")} /{" "}
              {CAMPAIGN_MESSAGE_MAX_LENGTH.toLocaleString("en-IN")} characters
            </span>
            <span className="mt-1 block text-[11px]">{CAMPAIGN_TEMPLATE_HINT}</span>
            {showMessageErrors && messageValidation.lengthError ? (
              <span className="mt-1 block text-[11px] text-red-600">
                {messageValidation.lengthError}
              </span>
            ) : null}
            {showMessageErrors
              ? messageValidation.unknownVariableErrors.map((err) => (
                  <span key={err} className="mt-1 block text-[11px] text-red-600">
                    {err}
                  </span>
                ))
              : null}
            <p className="mt-3 text-xs font-medium uppercase text-mid-green">
              Live preview
              {newCampaignPreview.isSample ? (
                <span className="ml-2 font-normal normal-case text-mid-green/80">
                  Sample preview
                </span>
              ) : null}
            </p>
            <pre className="mt-1 whitespace-pre-wrap rounded-lg bg-dark-secondary/[0.06] p-3 text-xs text-dark-primary">
              {newCampaignPreview.text || "—"}
            </pre>
          </label>
          <label className="block text-xs text-mid-green">
            Audience source
            <select
              className={`${fieldClass} mt-1 w-full`}
              value={draft.recipientMode}
              onChange={(e) => {
                const mode = e.target.value as typeof draft.recipientMode;
                setDraft((d) => ({
                  ...d,
                  recipientMode: mode,
                }));
                if (mode === "CSV") {
                  setTouched((t) => ({ ...t, csvRecipients: true }));
                }
              }}
            >
              <option value="TELEMARKETING">Telemarketing contacts</option>
              <option value="LEADS">Leads</option>
              <option value="CSV">CSV upload</option>
            </select>
          </label>
          {draft.recipientMode === "CSV" ? (
            <CampaignCsvUploadPanel
              rowCount={draft.csvRows.length}
              error={fieldErrors.csvRecipients ?? null}
              onFileAreaClick={() =>
                setTouched((t) => ({ ...t, csvRecipients: true }))
              }
              onFileSelect={(f) => {
                setTouched((t) => ({ ...t, csvRecipients: true }));
                onCsvFile(f);
              }}
            />
          ) : recipientPreviewText ? (
            <p className="text-xs text-mid-green" aria-live="polite">
              {recipientPreviewText}
            </p>
          ) : null}
        </div>
        <div className="flex gap-2 border-t border-dark-primary/8 px-5 py-4">
          <button
            type="button"
            disabled={saving || !canSaveDraft}
            onClick={() => attemptSave(false)}
            className="flex-1 rounded-full border border-dark-primary/10 py-2 text-sm disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save draft"}
          </button>
          <button
            type="button"
            disabled={
              saving ||
              (draft.launchMode === "INSTANT" ? !canLaunchNow : !canSchedule)
            }
            onClick={() => attemptSave(draft.launchMode === "INSTANT")}
            className="flex-1 rounded-full bg-mid-green py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {draft.launchMode === "INSTANT" ? "Launch" : "Schedule"}
          </button>
        </div>
      </aside>
    </div>
  );
}

function LaunchModeToggle({
  mode,
  onChange,
}: {
  mode: "INSTANT" | "SCHEDULED";
  onChange: (m: "INSTANT" | "SCHEDULED") => void;
}) {
  return (
    <div className="flex rounded-full bg-dark-secondary/8 p-1 text-xs font-medium">
      {(["INSTANT", "SCHEDULED"] as const).map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => onChange(m)}
          className={`flex-1 rounded-full py-2 ${
            mode === m ? "bg-white text-dark-primary shadow-sm" : "text-mid-green"
          }`}
        >
          {m === "INSTANT" ? "Instant" : "Scheduled"}
        </button>
      ))}
    </div>
  );
}