"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { LeadRow } from "@/components/leads/types";
import type { LeadStage } from "@prisma/client";
import {
  EXIT_STAGES,
  LEAD_PRIORITY_LABELS,
  LEAD_STAGE_HINTS,
  LEAD_STAGE_LABELS,
  PROCESS_STAGES,
} from "@/lib/leads/constants";
import {
  PIPELINE_PRIORITY_FILTER_OPTIONS,
  formatPipelineLeadSummary,
  groupPipelineLeadsByStage,
  pipelineFiltersActive,
  pipelineLeadMatchesPriority,
  pipelineLeadMatchesSearch,
  pipelineStageCounts,
  type PipelineFilterState,
} from "@/lib/leads/pipeline-filter";
import { pipelineLeadsFetchUrl } from "@/lib/leads/pipeline-list-fetch";
import { sumLeadStageCounts } from "@/lib/leads/stage-count-totals";
import {
  buildPipelineFiltersSearchParams,
  leadsTableViewPathFromSearchParams,
  parsePipelineFiltersFromSearchParams,
} from "@/lib/leads/leads-view-url";
import { canonicalSearch } from "@/lib/leads/query";

const fieldClass =
  "h-9 rounded-full border-0 bg-dark-secondary/[0.05] px-3 text-[13px] text-dark-primary outline-none focus:bg-white focus:ring-1 focus:ring-mid-green/30";

function pipelineLeadFilterFields(lead: LeadRow) {
  return {
    leadNumber: lead.leadNumber,
    customerName: lead.customerName,
    customerCompany: lead.customerCompany,
    subject: lead.subject,
    rawText: lead.rawText,
    assignedToName: lead.assignedTo?.name ?? null,
    priority: lead.priority,
  };
}

function StageColumn({
  stage,
  stepLabel,
  leads,
  busy,
  draggingId,
  setDraggingId,
  onDrop,
  tone = "process",
}: {
  stage: LeadStage;
  stepLabel: string;
  leads: LeadRow[];
  busy: boolean;
  draggingId: string | null;
  setDraggingId: (id: string | null) => void;
  onDrop: (stage: string) => void;
  tone?: "process" | "won" | "exit";
}) {
  const headerTone =
    tone === "won"
      ? "bg-mid-green/15"
      : tone === "exit"
        ? "bg-dark-primary/[0.04]"
        : "bg-dark-secondary/[0.04]";

  return (
    <div
      className={`flex w-72 shrink-0 flex-col rounded-2xl ${headerTone}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={() => onDrop(stage)}
    >
      <div className="flex items-start justify-between gap-2 px-3 py-3">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-wide text-mid-green">
            {stepLabel}
          </p>
          <h2 className="text-sm font-semibold text-dark-primary">
            {LEAD_STAGE_LABELS[stage]}
          </h2>
          <p className="mt-0.5 line-clamp-1 text-[11px] text-mid-green">
            {LEAD_STAGE_HINTS[stage]}
          </p>
        </div>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs tabular-nums">
          {leads.length}
        </span>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto px-2 pb-3">
        {leads.map((lead) => (
          <div
            key={lead.id}
            draggable={!busy}
            onDragStart={() => setDraggingId(lead.id)}
            onDragEnd={() => setDraggingId(null)}
            className={`cursor-grab rounded-xl border border-dark-primary/8 bg-white p-3 shadow-sm active:cursor-grabbing ${
              draggingId === lead.id ? "opacity-60" : ""
            }`}
          >
            <Link
              href={`/leads/${lead.id}`}
              className="text-xs font-medium text-mid-green hover:underline"
            >
              {lead.leadNumber}
            </Link>
            <p className="mt-1 text-sm font-medium text-dark-primary">
              {lead.customerCompany || lead.customerName || "Untitled"}
            </p>
            <p className="mt-0.5 line-clamp-2 text-xs text-mid-green">
              {lead.subject || lead.rawText.slice(0, 80)}
            </p>
            <div className="mt-2 flex items-center justify-between text-[11px]">
              <span
                className={
                  lead.priority === "HOT" ? "text-red-600" : "text-mid-green"
                }
              >
                {LEAD_PRIORITY_LABELS[
                  lead.priority as keyof typeof LEAD_PRIORITY_LABELS
                ] || lead.priority}
              </span>
              <span className="text-mid-green">
                {lead.assignedTo?.name?.split(" ")[0] || "Unassigned"}
              </span>
            </div>
          </div>
        ))}
        {!leads.length ? (
          <p className="px-2 py-6 text-center text-xs text-mid-green/70">
            Drop leads here
          </p>
        ) : null}
      </div>
    </div>
  );
}

export default function PipelinePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [rows, setRows] = useState<LeadRow[]>([]);
  const [stageCounts, setStageCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [filters, setFilters] = useState<PipelineFilterState>(() =>
    parsePipelineFiltersFromSearchParams(
      new URLSearchParams(searchParams.toString())
    )
  );
  const [debouncedQuery, setDebouncedQuery] = useState(filters.query);

  const tableViewHref = useMemo(
    () =>
      leadsTableViewPathFromSearchParams(
        new URLSearchParams(searchParams.toString())
      ),
    [searchParams]
  );

  useEffect(() => {
    const handle = setTimeout(() => setDebouncedQuery(filters.query), 220);
    return () => clearTimeout(handle);
  }, [filters.query]);

  const committedFilters = useMemo(
    () => ({ query: debouncedQuery, priority: filters.priority }),
    [debouncedQuery, filters.priority]
  );

  useEffect(() => {
    function onPop() {
      const parsed = parsePipelineFiltersFromSearchParams(
        new URLSearchParams(window.location.search)
      );
      setFilters(parsed);
      setDebouncedQuery(parsed.query);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const desired = buildPipelineFiltersSearchParams(committedFilters).toString();
    const current = searchParams.toString();
    if (canonicalSearch(current) === canonicalSearch(desired)) return;
    router.replace(
      desired ? `/leads/pipeline?${desired}` : "/leads/pipeline",
      { scroll: false }
    );
  }, [committedFilters, router, searchParams]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(pipelineLeadsFetchUrl(committedFilters));
      const data = await res.json();
      setRows(Array.isArray(data.items) ? data.items : []);
      setStageCounts(
        data.stageCounts && typeof data.stageCounts === "object"
          ? data.stageCounts
          : {}
      );
    } finally {
      setLoading(false);
    }
  }, [committedFilters]);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleRows = useMemo(
    () =>
      rows.filter((row) => {
        const fields = pipelineLeadFilterFields(row);
        return (
          pipelineLeadMatchesSearch(fields, committedFilters.query) &&
          pipelineLeadMatchesPriority(row.priority, committedFilters.priority)
        );
      }),
    [rows, committedFilters]
  );

  const byStage = useMemo(
    () => groupPipelineLeadsByStage(visibleRows, [...PROCESS_STAGES, ...EXIT_STAGES]),
    [visibleRows]
  );

  const filtersActive = pipelineFiltersActive(committedFilters);
  const serverStageTotal = sumLeadStageCounts(stageCounts);
  const totalCount = serverStageTotal > 0 ? serverStageTotal : rows.length;
  const visibleCount = visibleRows.length;
  const processCount = useMemo(
    () => pipelineStageCounts(byStage, PROCESS_STAGES),
    [byStage]
  );
  const exitCount = useMemo(
    () => pipelineStageCounts(byStage, EXIT_STAGES),
    [byStage]
  );
  const leadSummaryLabel = useMemo(
    () =>
      formatPipelineLeadSummary({
        processCount,
        exitCount,
        totalCount,
        visibleCount,
        filtersActive,
      }),
    [processCount, exitCount, totalCount, visibleCount, filtersActive]
  );

  async function moveLead(id: string, toStage: string) {
    const needsReason = toStage === "DISQUALIFIED" || toStage === "DEAL_LOST";
    const reason = needsReason
      ? window.prompt(
          toStage === "DISQUALIFIED"
            ? "Disqualification reason (required):"
            : "Deal lost reason (required):"
        ) || ""
      : "";
    if (needsReason && !reason.trim()) return;

    const prevStage = rows.find((r) => r.id === id)?.leadStage;
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, leadStage: toStage } : r))
    );
    setBusy(true);
    try {
      const res = await fetch(`/api/leads/${id}/stage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toStage, reason }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        window.alert(data.error || "Stage update failed");
        if (prevStage) {
          setRows((prev) =>
            prev.map((r) =>
              r.id === id ? { ...r, leadStage: prevStage } : r
            )
          );
        }
        return;
      }
    } finally {
      setBusy(false);
      setDraggingId(null);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-dark-primary">
              Lead Pipeline
            </h1>
            <p className="text-sm text-mid-green">
              Qualification flow: New → Contacted → Qualified → Quote → Negotiate
              → Won ·{" "}
              {loading ? "…" : leadSummaryLabel}
            </p>
            <p className="text-xs text-mid-green/90">
              Stage totals use the same server counts as the leads table (search and
              priority filters apply here; table date/channel/stage filters do not).
            </p>
          </div>
          <Link
            href={tableViewHref}
            className="rounded-full bg-dark-secondary/8 px-3 py-1.5 text-sm"
          >
            Table view
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dark-primary/8 bg-white px-3 py-2">
          <div className="relative min-w-[12rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mid-green/60" />
            <input
              className={`${fieldClass} w-full pl-9`}
              placeholder="Search leads"
              value={filters.query}
              onChange={(e) =>
                setFilters((f) => ({ ...f, query: e.target.value }))
              }
              aria-label="Search pipeline leads"
            />
          </div>
          <select
            className={fieldClass}
            value={filters.priority}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                priority: e.target.value as PipelineFilterState["priority"],
              }))
            }
            aria-label="Filter by priority"
          >
            {PIPELINE_PRIORITY_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value || "all"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {filtersActive ? (
            <button
              type="button"
              className="rounded-full px-3 py-1.5 text-sm text-mid-green hover:underline"
              onClick={() => setFilters({ query: "", priority: "" })}
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto pb-2">
        {PROCESS_STAGES.map((stage, index) => (
          <StageColumn
            key={stage}
            stage={stage}
            stepLabel={
              stage === "CLOSED_WON" ? "Outcome" : `Step ${index + 1}`
            }
            leads={byStage[stage] || []}
            busy={busy}
            draggingId={draggingId}
            setDraggingId={setDraggingId}
            onDrop={(s) => {
              if (draggingId) void moveLead(draggingId, s);
            }}
            tone={stage === "CLOSED_WON" ? "won" : "process"}
          />
        ))}

        <div className="flex w-6 shrink-0 items-center justify-center">
          <div className="h-full w-px bg-dark-primary/15" />
        </div>

        <div className="flex shrink-0 flex-col justify-center px-1">
          <p className="rotate-180 text-[10px] font-medium uppercase tracking-wide text-mid-green [writing-mode:vertical-rl]">
            Exit
          </p>
        </div>

        {EXIT_STAGES.map((stage) => (
          <StageColumn
            key={stage}
            stage={stage}
            stepLabel="Exit"
            leads={byStage[stage] || []}
            busy={busy}
            draggingId={draggingId}
            setDraggingId={setDraggingId}
            onDrop={(s) => {
              if (draggingId) void moveLead(draggingId, s);
            }}
            tone="exit"
          />
        ))}
      </div>
    </div>
  );
}
