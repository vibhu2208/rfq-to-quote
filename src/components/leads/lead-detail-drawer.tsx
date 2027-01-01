"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { formatMoney } from "@/lib/accounting/money";
import { useCrmPermissions } from "@/lib/access/client";
import { useSession } from "next-auth/react";
import { leadActivityActorFromUser } from "@/lib/leads/activity-actor";
import { format, formatDistanceToNowStrict } from "date-fns";
import { shouldShowLeadRequirementSubject } from "@/lib/lead-requirement-display";
import { ChevronDown, X } from "lucide-react";
import { LeadOwnerPicker } from "@/components/leads/lead-owner-picker";
import { DateTimePicker } from "@/components/ui/date-time-picker";
import { useLeadDetail } from "@/hooks/use-lead-detail";
import {
  LEAD_CHANNEL_LABELS,
  LEAD_INTAKE_LABELS,
  LEAD_PRIORITIES,
  LEAD_PRIORITY_LABELS,
  LEAD_STAGE_LABELS,
  LEAD_STAGES,
} from "@/lib/leads/constants";
import {
  continueQuoteTarget,
  formatLeadCompactTimestamp,
  leadOwnerLabel,
} from "@/components/leads/leads-workbench-helpers";
import { validateFutureDateTime } from "@/lib/datetime/future-datetime";
import {
  CONVERT_QUOTE_FAILED_MESSAGE,
  userFacingConvertQuoteError,
  userFacingParseError,
} from "@/lib/fetch-error";
import { useFutureDateTimeField } from "@/lib/datetime/use-future-datetime-field";
import { parseLocalDateTimeValue } from "@/components/ui/date-time-picker";
import {
  followUpCompletedTimelineTitle,
  followUpScheduledTimelineTitle,
} from "@/lib/leads/follow-up-timeline";
import {
  isOptimisticFollowUpId,
  nextOpenFollowUpDueAt,
  openFollowUps,
} from "@/lib/leads/follow-up-optimistic";
import { isFollowUpOverdue } from "@/lib/leads/primary-open-follow-up";
import { useToast } from "@/components/app-toast";
import {
  isSeededNextFollowUpOverdue,
  type LeadDrawerDetailPlaceholder,
} from "@/lib/leads/drawer-seed";
import { leadDetailFetchErrorStatus } from "@/lib/leads/lead-detail-query";
import { leadsKeys } from "@/lib/leads/query";
import {
  formatLeadExtractedRfqLineCount,
  leadExtractedRfqItems,
  leadExtractedRfqLineCountForDisplay,
  leadRequirementQtyPillLabel,
  leadRequirementRawTextForDisplay,
} from "@/lib/leads/extracted-rfq-display";
import { leadContactBlurSaveIntent } from "@/lib/lead-contact-field-blur";
import { leadEmailFieldError } from "@/lib/lead-email";
import { leadPhoneFieldError } from "@/lib/lead-phone";
import {
  isLeadFollowUpActionBusy,
  isLeadFollowUpRowBusy,
  leadCreateQuoteButtonLabel,
  leadFollowUpActionButtonLabel,
  type LeadFollowUpBusyState,
} from "@/lib/leads/follow-up-action-ui";

function DrawerCollapse({
  title,
  meta,
  open,
  onToggle,
  children,
}: {
  title: string;
  meta?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-dark-primary/10 pt-3">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-2 py-1 text-left"
        aria-expanded={open}
      >
        <span className="min-w-0 flex-1 text-sm font-semibold text-dark-primary">
          {title}
        </span>
        {meta ? (
          <span className="truncate text-xs text-mid-green">{meta}</span>
        ) : null}
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-mid-green transition-transform ${
            open ? "rotate-180" : ""
          }`}
          strokeWidth={1.5}
        />
      </button>
      {open ? <div className="pt-3">{children}</div> : null}
    </section>
  );
}

function activityActorSuffix(
  activity: { actor?: { name?: string | null; email?: string | null } | null }
): string {
  if (!activity.actor) return "";
  const label = activity.actor.name || activity.actor.email;
  return label ? ` · ${label}` : "";
}

function SkeletonBar({ className }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-dark-secondary/20 ${className || ""}`}
    />
  );
}

function LeadDrawerSkeleton({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex h-full min-h-0 flex-col" aria-busy="true" aria-label="Loading lead">
      <div className="shrink-0 border-b border-dark-primary/8 px-5 pt-4 pb-3">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <SkeletonBar className="h-7 w-48" />
            <SkeletonBar className="h-4 w-64 max-w-full" />
          </div>
          <div className="flex shrink-0 items-center gap-2 pt-0.5">
            <SkeletonBar className="h-8 w-24 rounded-md" />
            <SkeletonBar className="h-8 w-12 rounded-md" />
            <SkeletonBar className="h-8 w-20 rounded-md" />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-md p-1 text-mid-green/70 hover:bg-dark-secondary/8 hover:text-dark-primary"
            aria-label="Close"
          >
            <X className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-4 border-t border-dark-primary/8 pt-3">
          <div className="space-y-2">
            <SkeletonBar className="h-3 w-16" />
            <SkeletonBar className="h-5 w-36 max-w-full" />
          </div>
          <div className="space-y-2">
            <SkeletonBar className="h-3 w-16" />
            <SkeletonBar className="h-5 w-28 max-w-full" />
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <div className="space-y-5 rounded-2xl border border-dark-primary/8 bg-white p-4 shadow-[0_1px_0_rgba(11,43,38,0.04)]">
          <div className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <SkeletonBar className="h-5 w-28" />
              <SkeletonBar className="h-4 w-24" />
            </div>
            <SkeletonBar className="h-4 w-full max-w-md" />
            <SkeletonBar className="h-44 w-full rounded-xl" />
            <SkeletonBar className="h-3 w-40" />
          </div>

          <div className="space-y-3 border-t border-dark-primary/8 pt-4">
            <SkeletonBar className="h-5 w-40" />
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <SkeletonBar className="h-3 w-16" />
                  <SkeletonBar className="h-11 w-full" />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t border-dark-primary/8 pt-4">
            <div className="flex items-center justify-between">
              <SkeletonBar className="h-5 w-24" />
              <SkeletonBar className="h-4 w-16" />
            </div>
            <SkeletonBar className="h-16 w-full rounded-xl" />
          </div>

          <div className="space-y-3 border-t border-dark-primary/8 pt-4">
            <div className="flex items-center justify-between">
              <SkeletonBar className="h-5 w-28" />
              <SkeletonBar className="h-4 w-12" />
            </div>
            <SkeletonBar className="h-14 w-full rounded-xl" />
            <SkeletonBar className="h-14 w-full rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

type LeadDetail = {
  id: string;
  leadNumber: string;
  channel: string;
  subject: string;
  rawText: string;
  customerName: string;
  customerCompany: string;
  customerEmail: string;
  customerPhone: string;
  category: string;
  parsedCategory: string | null;
  parsedSpecs: unknown;
  productSelections?: unknown;
  extractedRfqLineCount?: number | null;
  parseConfidence: number | null;
  parseError: string | null;
  leadStage: string;
  priority: string;
  intakeKind: "REQUIREMENT" | "JUNK" | "SKIPPED";
  junkReason: string;
  expectedValue: string | number | null;
  expectedClosureAt: string | null;
  nextFollowUpAt: string | null;
  disqualifyReason: string;
  createdAt: string;
  updatedAt: string;
  assignedTo: { id: string; name: string; email: string } | null;
  quotes: {
    id: string;
    quoteNumber: string;
    quoteName?: string;
    status: string;
    grandTotal: string | number;
    version: number;
    needsAssistance?: boolean;
    assistanceReason?: string;
    lastBuyerReplyAt?: string | null;
    lastReplyIntent?: string | null;
    lastAnalysisSummary?: string;
    messages?: {
      id: string;
      subject: string;
      body: string;
      intent: string | null;
      analysis: unknown;
      createdAt: string;
      fromEmail: string;
    }[];
  }[];
  activities: {
    id: string;
    type: string;
    title: string;
    body: string;
    createdAt: string;
  }[];
  followUps: {
    id: string;
    type: string;
    status: string;
    dueAt: string;
    title: string;
    notes: string;
  }[];
};

type User = { id: string; name: string; email: string };

export type LeadDrawerRowPatch = {
  leadStage?: string;
  priority?: string;
  intakeKind?: "REQUIREMENT" | "JUNK" | "SKIPPED";
  assignedTo?: User | null;
  nextFollowUpAt?: string | null;
  customerName?: string;
  customerCompany?: string;
  customerEmail?: string;
  customerPhone?: string;
  subject?: string;
  rawText?: string;
  category?: string;
  expectedValue?: string | number | null;
};

type Props = {
  leadId: string | null;
  open: boolean;
  onClose: () => void;
  /** Optional users from parent — avoids refetching /api/leads/users on every open. */
  users?: User[];
  /** List-row snapshot for instant drawer chrome; full detail still fetched via placeholderData. */
  drawerPlaceholder?: LeadDrawerDetailPlaceholder;
  onChanged?: (patch?: LeadDrawerRowPatch) => void;
};

function leadQuoteLabel(q: { quoteNumber: string; quoteName?: string }) {
  const name = q.quoteName?.trim();
  return name ? `${q.quoteNumber} · ${name}` : q.quoteNumber;
}


export function LeadDetailDrawer({
  leadId,
  open,
  onClose,
  users: usersProp = [],
  drawerPlaceholder,
  onChanged,
}: Props) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const perms = useCrmPermissions();
  const { data: session } = useSession();
  const schedulingActor = leadActivityActorFromUser(session?.user);
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [creatingQuote, setCreatingQuote] = useState(false);
  const [schedulingFollowUp, setSchedulingFollowUp] = useState(false);
  const [followBusy, setFollowBusy] = useState<LeadFollowUpBusyState>(null);
  const [persistingFollowUpIds, setPersistingFollowUpIds] = useState<
    Set<string>
  >(() => new Set());
  const [queuedCompleteIds, setQueuedCompleteIds] = useState<Set<string>>(
    () => new Set()
  );
  const queuedCompleteRef = useRef<Set<string>>(new Set());
  const patchSeqRef = useRef(0);
  const [phoneError, setPhoneError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [customerNameError, setCustomerNameError] = useState("");
  const [customerNameFieldKey, setCustomerNameFieldKey] = useState(0);
  const [note, setNote] = useState("");
  const [followTitle, setFollowTitle] = useState("");
  const [followDue, setFollowDue] = useState("");
  const [followType, setFollowType] = useState("CALL");
  const [stageReason, setStageReason] = useState("");
  const [rfqOpen, setRfqOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [followOpen, setFollowOpen] = useState(false);
  const [quotesOpen, setQuotesOpen] = useState(false);
  const followDueFutureError = useFutureDateTimeField(
    followDue,
    open && followOpen
  );

  const users = usersProp;
  const {
    data: leadData,
    isLoading,
    isFetching,
    isFetched,
    isError,
    error: fetchError,
    isPlaceholderData,
    refetch,
  } = useLeadDetail(leadId, {
    view: "drawer",
    enabled: open && Boolean(leadId),
    drawerPlaceholder:
      drawerPlaceholder?.id === leadId ? drawerPlaceholder : undefined,
  });
  const rawLead = (leadData as LeadDetail | null | undefined) ?? null;
  const seededLead =
    drawerPlaceholder?.id === leadId
      ? (drawerPlaceholder as LeadDetail)
      : null;
  const fetchErrorStatus = leadDetailFetchErrorStatus(fetchError);
  const fetchFailedNon404 = Boolean(isError && fetchErrorStatus !== 404);
  // Only treat data as ready when it matches the open lead (avoids stale flash).
  let lead =
    rawLead && leadId && rawLead.id === leadId ? rawLead : null;
  if (!lead && fetchFailedNon404 && seededLead) {
    lead = seededLead;
  }
  const showLeadNotFound =
    Boolean(leadId) && isFetched && !isError && !lead;
  const loading =
    Boolean(leadId) &&
    !lead &&
    (isLoading || isFetching || !isFetched) &&
    !isError;

  function setLead(updater: (prev: LeadDetail | null) => LeadDetail | null) {
    if (!leadId) return;
    queryClient.setQueryData(
      leadsKeys.detail(leadId, "drawer"),
      (prev: LeadDetail | null | undefined) => updater(prev ?? null)
    );
  }

  async function load() {
    await refetch();
  }

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  useEffect(() => {
    setRfqOpen(false);
    setActivityOpen(false);
    setFollowOpen(false);
    setQuotesOpen(false);
    setPhoneError("");
    setEmailError("");
    setCustomerNameError("");
    setCustomerNameFieldKey(0);
  }, [leadId]);

  async function patch(body: Record<string, unknown>) {
    if (!leadId) return;
    const seq = ++patchSeqRef.current;
    const assignmentOnly =
      Object.keys(body).length === 1 && "assignedToUserId" in body;
    const previousAssignedTo = lead?.assignedTo ?? null;
    if (assignmentOnly) {
      const nextId =
        typeof body.assignedToUserId === "string" ? body.assignedToUserId : null;
      const nextUser = nextId
        ? users.find((u) => u.id === nextId) || {
            id: nextId,
            name: "",
            email: "",
          }
        : null;
      setLead((prev) => (prev ? { ...prev, assignedTo: nextUser } : prev));
      onChanged?.({ assignedTo: nextUser });
    } else {
      setSaving(true);
    }
    try {
      const res = await fetch(`/api/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        if (seq !== patchSeqRef.current) return;
        if (assignmentOnly) {
          setLead((prev) =>
            prev ? { ...prev, assignedTo: previousAssignedTo } : prev
          );
          onChanged?.({ assignedTo: previousAssignedTo });
        }
        const data = (await res.json().catch(() => ({}))) as {
          error?: string | { fieldErrors?: Record<string, string[]> };
          fieldErrors?: Record<string, string[]>;
        };
        const fieldErrors =
          data.fieldErrors ||
          (typeof data.error === "object" && data.error && "fieldErrors" in data.error
            ? (data.error.fieldErrors as Record<string, string[]>)
            : undefined);
        const phoneMsg = fieldErrors?.customerPhone?.[0];
        const emailMsg = fieldErrors?.customerEmail?.[0];
        const customerNameMsg = fieldErrors?.customerName?.[0];
        if (phoneMsg) setPhoneError(phoneMsg);
        if (emailMsg) setEmailError(emailMsg);
        if (customerNameMsg) {
          setCustomerNameError(customerNameMsg);
          setCustomerNameFieldKey((k) => k + 1);
        }
        if (!phoneMsg && !emailMsg && !customerNameMsg) {
          const err =
            typeof data.error === "string"
              ? data.error
              : "Save failed";
          window.alert(err);
        }
        return;
      }
      const updated = (await res.json()) as Partial<LeadDetail> & {
        assignedTo?: User | null;
        loggedActivities?: Array<{
          id: string;
          type: string;
          title: string;
          body?: string;
          createdAt: string;
        }>;
      };
      if (seq !== patchSeqRef.current) return;
      const loggedActivities = updated.loggedActivities ?? [];
      setLead((prev) => {
        if (!prev) return prev;
        const next = { ...prev, ...updated };
        delete (next as { loggedActivities?: unknown }).loggedActivities;
        if (loggedActivities.length > 0) {
          next.activities = [
            ...loggedActivities.map((a) => ({
              id: a.id,
              type: a.type,
              title: a.title,
              body: a.body || "",
              createdAt: a.createdAt,
            })),
            ...prev.activities,
          ];
        }
        return next;
      });
      const rowPatch: LeadDrawerRowPatch = {};
      if (updated.priority !== undefined) rowPatch.priority = updated.priority;
      if (updated.customerName !== undefined)
        rowPatch.customerName = updated.customerName;
      if (updated.customerCompany !== undefined)
        rowPatch.customerCompany = updated.customerCompany;
      if (updated.customerEmail !== undefined)
        rowPatch.customerEmail = updated.customerEmail;
      if (updated.customerPhone !== undefined)
        rowPatch.customerPhone = updated.customerPhone;
      if (updated.subject !== undefined) rowPatch.subject = updated.subject;
      if (updated.rawText !== undefined) rowPatch.rawText = updated.rawText;
      if (updated.category !== undefined) rowPatch.category = updated.category;
      if (updated.expectedValue !== undefined)
        rowPatch.expectedValue = updated.expectedValue;
      if (updated.assignedTo !== undefined)
        rowPatch.assignedTo = updated.assignedTo;
      onChanged?.(rowPatch);
    } catch {
      if (seq !== patchSeqRef.current) return;
      if (assignmentOnly) {
        setLead((prev) =>
          prev ? { ...prev, assignedTo: previousAssignedTo } : prev
        );
        onChanged?.({ assignedTo: previousAssignedTo });
      }
    } finally {
      if (!assignmentOnly && seq === patchSeqRef.current) {
        setSaving(false);
      }
    }
  }

  function blurFieldSave(
    field:
      | "customerPhone"
      | "customerEmail"
      | "rawText"
      | "customerCompany"
      | "customerName",
    value: string,
    previous: string
  ) {
    if (field === "customerName") {
      const intent = leadContactBlurSaveIntent("customerName", value, previous);
      if (intent.action === "noop_clear_error") {
        setCustomerNameError("");
        return;
      }
      if (intent.action === "reject") {
        setCustomerNameError(intent.error);
        setCustomerNameFieldKey((k) => k + 1);
        return;
      }
      setCustomerNameError("");
      void patch({ customerName: intent.value });
      return;
    }
    const trimmed =
      field === "customerPhone" || field === "customerEmail"
        ? value.trim()
        : value;
    if (trimmed === previous) {
      if (field === "customerPhone") setPhoneError("");
      if (field === "customerEmail") setEmailError("");
      return;
    }
    if (field === "customerPhone") {
      const err = leadPhoneFieldError(trimmed);
      if (err) {
        setPhoneError(err);
        return;
      }
      setPhoneError("");
    }
    if (field === "customerEmail") {
      const err = leadEmailFieldError(trimmed);
      if (err) {
        setEmailError(err);
        return;
      }
      setEmailError("");
    }
    void patch({ [field]: trimmed });
  }

  async function changeStage(toStage: string) {
    if (!leadId || !lead || toStage === lead.leadStage) return;
    const needsReason = toStage === "DISQUALIFIED" || toStage === "DEAL_LOST";
    const reason = needsReason
      ? stageReason.trim() || window.prompt("Reason (required):") || ""
      : stageReason.trim();
    if (needsReason && !reason.trim()) return;

    const fromStage = lead.leadStage;
    const stageLabel =
      LEAD_STAGE_LABELS[toStage as keyof typeof LEAD_STAGE_LABELS] || toStage;
    const optimisticActivityId = `local-stage-${Date.now()}`;

    setLead((prev) =>
      prev
        ? {
            ...prev,
            leadStage: toStage,
            activities: [
              {
                id: optimisticActivityId,
                type: "STAGE_CHANGED",
                title: `Stage → ${stageLabel}`,
                body: reason,
                createdAt: new Date().toISOString(),
              },
              ...prev.activities,
            ],
          }
        : prev
    );
    onChanged?.({ leadStage: toStage });

    setSaving(true);
    try {
      const res = await fetch(`/api/leads/${leadId}/stage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toStage, reason }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setLead((prev) =>
          prev
            ? {
                ...prev,
                leadStage: fromStage,
                activities: prev.activities.filter(
                  (a) => a.id !== optimisticActivityId
                ),
              }
            : prev
        );
        onChanged?.({ leadStage: fromStage });
        window.alert(data.error || "Stage update failed");
        return;
      }
      const updated = (await res.json()) as { leadStage?: string };
      setStageReason("");
      const resolvedStage = updated.leadStage || toStage;
      setLead((prev) =>
        prev ? { ...prev, leadStage: resolvedStage } : prev
      );
      onChanged?.({ leadStage: resolvedStage });
    } finally {
      setSaving(false);
    }
  }

  async function createQuote() {
    if (!leadId) return;
    const draft = lead ? continueQuoteTarget(lead.quotes) : null;
    const sentQuotes = (lead?.quotes || []).filter((q) => q.status !== "DRAFT");
    if (sentQuotes.length > 0 && draft) {
      const ok = window.confirm(
        `This lead already has quote ${draft.quoteNumber}. Open that draft instead of creating another quote?`
      );
      if (ok) {
        router.push(`/quotes/${draft.id}`);
        return;
      }
      if (
        !window.confirm(
          "Create another quote for this lead anyway? You can keep multiple drafts."
        )
      ) {
        return;
      }
    }
    setCreatingQuote(true);
    try {
      const res = await fetch(`/api/rfqs/${leadId}/convert-quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          lead?.productSelections != null
            ? { productSelections: lead.productSelections }
            : {}
        ),
      });
      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        error?: string;
      };
      if (!res.ok) {
        window.alert(userFacingConvertQuoteError(data.error));
        return;
      }
      if (!data.id) {
        window.alert(CONVERT_QUOTE_FAILED_MESSAGE);
        await load();
        return;
      }
      // Navigate first — do not onClose() before push. Closing clears
      // drawerLeadId and the workbench URL sync can router.replace(/leads)
      // after this push, which looks like a silent no-op.
      onChanged?.();
      router.push(`/quotes/${data.id}`);
    } catch {
      window.alert(CONVERT_QUOTE_FAILED_MESSAGE);
    } finally {
      setCreatingQuote(false);
    }
  }

  async function promoteFromJunk() {
    if (!leadId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/leads/${leadId}/promote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        window.alert(data.error || "Could not promote");
        return;
      }
      setLead((prev) =>
        prev ? { ...prev, intakeKind: "REQUIREMENT" } : prev
      );
      onChanged?.({ intakeKind: "REQUIREMENT" });
    } finally {
      setSaving(false);
    }
  }

  async function addNote() {
    if (!leadId || !note.trim()) return;
    const body = note.trim();
    const res = await fetch(`/api/leads/${leadId}/activities`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    });
    if (!res.ok) return;
    const created = (await res.json().catch(() => null)) as {
      id?: string;
      type?: string;
      title?: string;
      body?: string;
      createdAt?: string;
    } | null;
    setNote("");
    setLead((prev) =>
      prev
        ? {
            ...prev,
            activities: [
              {
                id: created?.id || `local-${Date.now()}`,
                type: created?.type || "NOTE",
                title: created?.title || "Note",
                body: created?.body || body,
                createdAt: created?.createdAt || new Date().toISOString(),
              },
              ...prev.activities,
            ],
          }
        : prev
    );
    onChanged?.();
  }

  async function scheduleFollowUp() {
    if (!leadId || !followDue || schedulingFollowUp) return;
    setSchedulingFollowUp(true);
    const due = parseLocalDateTimeValue(followDue) ?? new Date(followDue);
    if (Number.isNaN(due.getTime())) {
      window.alert("Pick a valid date and time");
      setSchedulingFollowUp(false);
      return;
    }
    const futureErr = validateFutureDateTime(due);
    if (futureErr) {
      window.alert(futureErr);
      setSchedulingFollowUp(false);
      return;
    }
    const dueIso = due.toISOString();
    const optimisticId = `local-${Date.now()}`;
    const scheduledTitle = followTitle;
    setPersistingFollowUpIds((prev) => new Set(prev).add(optimisticId));
    setLead((prev) =>
      prev
        ? {
            ...prev,
            nextFollowUpAt: dueIso,
            followUps: [
              {
                id: optimisticId,
                type: followType,
                status: "PENDING",
                dueAt: dueIso,
                title: scheduledTitle,
                notes: "",
              },
              ...prev.followUps,
            ],
            activities: [
              {
                id: `optimistic-activity-${optimisticId}`,
                type: "FOLLOW_UP_SCHEDULED",
                title: followUpScheduledTimelineTitle(
                  followType,
                  due,
                  scheduledTitle
                ),
                body: "",
                createdAt: new Date().toISOString(),
                actor: schedulingActor,
              },
              ...prev.activities,
            ],
          }
        : prev
    );
    toast("Follow-up scheduled");
    let savedId: string | undefined;
    try {
      const res = await fetch(`/api/leads/${leadId}/follow-ups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: followType,
          dueAt: dueIso,
          title: followTitle,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast(
          typeof data.error === "string"
            ? data.error
            : "Could not schedule follow-up",
          "error"
        );
        queuedCompleteRef.current.delete(optimisticId);
        setQueuedCompleteIds(new Set(queuedCompleteRef.current));
        void refetch();
        return;
      }
      const created = (await res.json().catch(() => null)) as {
      id?: string;
      followUp?: {
        id?: string;
        type?: string;
        status?: string;
        dueAt?: string;
        title?: string;
        notes?: string;
      };
      type?: string;
      status?: string;
      dueAt?: string;
      title?: string;
      notes?: string;
      } | null;
      const savedRow = created?.followUp ?? created;
      savedId = savedRow?.id;
      const savedTitle = savedRow?.title || scheduledTitle;
      setFollowTitle("");
      setFollowDue("");
      setLead((prev) => {
        if (!prev) return prev;
        const withoutPlaceholder = prev.followUps.filter(
          (f) => f.id !== optimisticId
        );
        const saved = {
          id: savedRow?.id || optimisticId,
          type: savedRow?.type || followType,
          status: savedRow?.status || "PENDING",
          dueAt: savedRow?.dueAt || dueIso,
          title: savedTitle,
          notes: savedRow?.notes || "",
        };
        const rest = withoutPlaceholder.filter((f) => f.id !== saved.id);
        return {
          ...prev,
          nextFollowUpAt: dueIso,
          followUps: [saved, ...rest],
        };
      });
      onChanged?.({ nextFollowUpAt: dueIso });
      const shouldComplete = queuedCompleteRef.current.has(optimisticId);
      queuedCompleteRef.current.delete(optimisticId);
      setQueuedCompleteIds(new Set(queuedCompleteRef.current));
      if (shouldComplete && savedId) {
        void completeFollowUp(savedId);
      }
    } catch {
      toast("Could not schedule follow-up", "error");
      queuedCompleteRef.current.delete(optimisticId);
      setQueuedCompleteIds(new Set(queuedCompleteRef.current));
      void refetch();
    } finally {
      setPersistingFollowUpIds((prev) => {
        const next = new Set(prev);
        next.delete(optimisticId);
        return next;
      });
      setSchedulingFollowUp(false);
    }
  }

  async function completeFollowUp(followUpId: string) {
    if (!leadId || followBusy) return;
    if (isOptimisticFollowUpId(followUpId)) {
      queuedCompleteRef.current.add(followUpId);
      setQueuedCompleteIds(new Set(queuedCompleteRef.current));
      return;
    }
    const snapshot = queryClient.getQueryData(
      leadsKeys.detail(leadId, "drawer")
    ) as LeadDetail | null | undefined;
    const target = lead?.followUps.find((f) => f.id === followUpId);
    if (!target || (target.status !== "PENDING" && target.status !== "OVERDUE")) {
      return;
    }
    setFollowBusy({ id: followUpId, action: "complete" });
    let optimisticNextFollowUpAt: string | null = null;
    setLead((prev) => {
      if (!prev) return prev;
      const followUps = prev.followUps.map((f) =>
        f.id === followUpId ? { ...f, status: "DONE" as const } : f
      );
      optimisticNextFollowUpAt = nextOpenFollowUpDueAt(followUps);
      return {
        ...prev,
        followUps,
        nextFollowUpAt: optimisticNextFollowUpAt,
        activities: [
          {
            id: `optimistic-complete-${followUpId}`,
            type: "FOLLOW_UP_COMPLETED",
            title: followUpCompletedTimelineTitle(target.type, target.title),
            body: target.notes || "",
            createdAt: new Date().toISOString(),
          },
          ...prev.activities,
        ],
      };
    });
    onChanged?.({ nextFollowUpAt: optimisticNextFollowUpAt });
    try {
      const res = await fetch(`/api/leads/${leadId}/follow-ups`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ followUpId, action: "complete" }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        id?: string;
        status?: string;
      };
      if (!res.ok) {
        toast(
          typeof data.error === "string" ? data.error : "Could not complete follow-up",
          "error"
        );
        if (snapshot) {
          queryClient.setQueryData(leadsKeys.detail(leadId, "drawer"), snapshot);
        }
        onChanged?.(
          snapshot ? { nextFollowUpAt: snapshot.nextFollowUpAt } : undefined
        );
        return;
      }
      toast("Follow-up marked complete");
    } catch {
      toast("Could not complete follow-up", "error");
      if (snapshot) {
        queryClient.setQueryData(leadsKeys.detail(leadId, "drawer"), snapshot);
      }
      onChanged?.(
        snapshot ? { nextFollowUpAt: snapshot.nextFollowUpAt } : undefined
      );
    } finally {
      setFollowBusy(null);
    }
  }

  if (!open) return null;

  const latestQuote = lead?.quotes[0] || null;
  const resumeQuote = lead ? continueQuoteTarget(lead.quotes) : null;
  const nextFollowUp = lead ? openFollowUps(lead.followUps)[0] ?? null : null;
  const followUpOverduePill = nextFollowUp
    ? isFollowUpOverdue(nextFollowUp)
    : isPlaceholderData && lead?.nextFollowUpAt
      ? isSeededNextFollowUpOverdue(lead.nextFollowUpAt)
      : false;
  const rfqItems = lead ? leadExtractedRfqItems(lead) : [];
  const rfqLineCount = lead ? leadExtractedRfqLineCountForDisplay(lead) : 0;
  const requirementQtyPill = lead ? leadRequirementQtyPillLabel(lead) : null;
  const requirementDisplayRawText = lead ? leadRequirementRawTextForDisplay(lead) : "";
  const categoryLabel = lead
    ? lead.category || lead.parsedCategory || ""
    : "";
  const confidence =
    lead && typeof lead.parseConfidence === "number"
      ? Math.round(lead.parseConfidence * 100)
      : null;
  let rfqSummary = "";
  if (lead?.parsedSpecs && typeof lead.parsedSpecs === "object") {
    const root = lead.parsedSpecs as Record<string, unknown>;
    const meta = root._meta;
    if (meta && typeof meta === "object") {
      const raw = (meta as Record<string, unknown>).summary;
      if (typeof raw === "string") rfqSummary = raw.trim();
    }
  }
  const hasExtractedRfq = Boolean(
    lead &&
      (rfqItems.length ||
        categoryLabel ||
        lead.subject ||
        rfqSummary ||
        lead.parseError)
  );
  const negotiationQuotes =
    lead?.quotes.filter(
      (q) =>
        q.status === "UNDER_NEGOTIATION" ||
        q.status === "REVISED" ||
        q.needsAssistance ||
        Boolean(q.lastBuyerReplyAt) ||
        (q.messages && q.messages.length > 0)
    ) || [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-dark-primary/35"
        aria-label="Close lead drawer"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-drawer-title"
        className="relative flex h-full w-full max-w-xl translate-x-0 flex-col bg-background shadow-[-12px_0_40px_rgba(11,43,38,0.18)] transition-transform duration-200"
      >
        {loading ? (
          <LeadDrawerSkeleton onClose={onClose} />
        ) : showLeadNotFound ? (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-dark-primary/8 px-5 pt-4 pb-3">
              <h2
                id="lead-drawer-title"
                className="text-xl font-semibold text-dark-primary"
              >
                Lead
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="rounded-md p-1 text-mid-green/70 hover:bg-dark-secondary/8 hover:text-dark-primary"
                aria-label="Close"
              >
                <X className="h-5 w-5" strokeWidth={1.5} />
              </button>
            </div>
            <div className="px-5 py-4">
              <p className="text-sm text-mid-green">Lead not found.</p>
            </div>
          </>
        ) : fetchFailedNon404 && !lead ? (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-dark-primary/8 px-5 pt-4 pb-3">
              <h2
                id="lead-drawer-title"
                className="text-xl font-semibold text-dark-primary"
              >
                Lead
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="rounded-md p-1 text-mid-green/70 hover:bg-dark-secondary/8 hover:text-dark-primary"
                aria-label="Close"
              >
                <X className="h-5 w-5" strokeWidth={1.5} />
              </button>
            </div>
            <div className="px-5 py-4">
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
                role="alert"
              >
                <p className="min-w-0">Could not load this lead. Try again.</p>
                <button
                  type="button"
                  onClick={() => void refetch()}
                  className="shrink-0 rounded-md bg-red-900/10 px-2.5 py-1 text-xs font-semibold text-red-950 hover:bg-red-900/15"
                >
                  Retry
                </button>
              </div>
            </div>
          </>
        ) : lead ? (
          <>
        {/* Header blends with drawer background */}
        <div className="shrink-0 border-b border-dark-primary/8 px-5 pt-4 pb-3">
          <div className="flex flex-col gap-3 max-[420px]:gap-2.5 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              <h2
                id="lead-drawer-title"
                className="line-clamp-3 text-lg font-semibold leading-snug tracking-tight text-dark-primary sm:text-xl"
              >
                {lead.customerCompany ||
                  lead.customerName ||
                  lead.leadNumber ||
                  "Lead"}
              </h2>
              <p className="mt-1 line-clamp-2 text-sm text-mid-green">
                {lead.leadNumber}
                {" · "}
                {LEAD_STAGE_LABELS[
                  lead.leadStage as keyof typeof LEAD_STAGE_LABELS
                ] || lead.leadStage}
                {" · "}
                {LEAD_PRIORITY_LABELS[
                  lead.priority as keyof typeof LEAD_PRIORITY_LABELS
                ] || lead.priority}
                {" · "}
                {leadOwnerLabel(lead.assignedTo)}
                {lead.intakeKind !== "REQUIREMENT"
                  ? ` · ${LEAD_INTAKE_LABELS[lead.intakeKind]}`
                  : ""}
              </p>
              <p className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-mid-green/90">
                <span className="whitespace-nowrap">
                  Created {formatLeadCompactTimestamp(lead.createdAt)}
                </span>
                <span className="whitespace-nowrap">
                  Updated {formatLeadCompactTimestamp(lead.updatedAt)}
                </span>
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pt-0.5">
              {lead.intakeKind === "JUNK" || lead.intakeKind === "SKIPPED" ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void promoteFromJunk()}
                  className="rounded-md bg-amber-600 px-2.5 py-1.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  Promote
                </button>
              ) : resumeQuote ? (
                <Link
                  href={`/quotes/${resumeQuote.id}`}
                  prefetch={false}
                  className="rounded-md bg-mid-green px-2.5 py-1.5 text-sm font-semibold text-background hover:bg-dark-secondary"
                >
                  Continue quote
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={creatingQuote}
                  onClick={() => void createQuote()}
                  className="rounded-md bg-mid-green px-2.5 py-1.5 text-sm font-semibold text-background hover:bg-dark-secondary disabled:opacity-60"
                >
                  {leadCreateQuoteButtonLabel(creatingQuote, "drawer")}
                </button>
              )}
              <Link
                href={`/rfq/${lead.id}`}
                prefetch={false}
                className="rounded-md bg-dark-primary/8 px-2.5 py-1.5 text-sm font-semibold text-dark-primary hover:bg-dark-primary/12"
              >
                Open RFQ
              </Link>
              <Link
                href={`/leads/${lead.id}`}
                className="rounded-md bg-dark-primary/8 px-2.5 py-1.5 text-sm font-semibold text-dark-primary hover:bg-dark-primary/12"
              >
                Full page
              </Link>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-md p-1 text-mid-green/70 hover:bg-dark-secondary/8 hover:text-dark-primary"
              aria-label="Close"
            >
              <X className="h-5 w-5" strokeWidth={1.5} />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-x-3 gap-y-2 border-t border-dark-primary/8 pt-3 sm:grid-cols-3 sm:gap-y-1">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wide text-mid-green/80">
                Owner
              </p>
              {perms.canAssignLeads ? (
                <div className="mt-1">
                  <LeadOwnerPicker
                    value={lead.assignedTo?.id || ""}
                    users={users}
                    current={lead.assignedTo}
                    ariaLabel="Owner"
                    variant="meta"
                    onChange={(userId) =>
                      void patch({ assignedToUserId: userId })
                    }
                  />
                </div>
              ) : (
                <p className="mt-1 truncate text-base font-semibold text-dark-primary">
                  {leadOwnerLabel(lead.assignedTo)}
                </p>
              )}
            </div>
            <div className="min-w-0 sm:col-span-1">
              <p className="text-[11px] uppercase tracking-wide text-mid-green/80">
                Quotation
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuotesOpen((v) => !v);
                  setFollowOpen(false);
                }}
                title={
                  latestQuote
                    ? `${leadQuoteLabel(latestQuote)} · ${formatMoney(latestQuote.grandTotal)}`
                    : undefined
                }
                className={`mt-1 flex w-full items-start gap-1 text-left text-base font-semibold underline decoration-mid-green/40 underline-offset-4 transition hover:text-mid-green hover:decoration-mid-green ${
                  quotesOpen ? "text-mid-green" : "text-dark-primary"
                }`}
              >
                <span className="min-w-0 whitespace-normal break-words leading-snug">
                  {latestQuote ? (
                    <>
                      <span className="block">{leadQuoteLabel(latestQuote)}</span>
                      <span className="mt-0.5 block text-sm font-medium text-mid-green">
                        {formatMoney(latestQuote.grandTotal)}
                      </span>
                    </>
                  ) : (
                    "None yet"
                  )}
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 transition-transform ${
                    quotesOpen ? "rotate-180" : ""
                  }`}
                  strokeWidth={1.75}
                />
              </button>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wide text-mid-green/80">
                Follow-up
              </p>
              <button
                type="button"
                onClick={() => {
                  setFollowOpen((v) => !v);
                  setQuotesOpen(false);
                }}
                className={`mt-1 flex w-full items-center gap-1 truncate text-left text-base font-semibold underline decoration-mid-green/40 underline-offset-4 transition hover:text-mid-green hover:decoration-mid-green ${
                  followOpen ? "text-mid-green" : "text-dark-primary"
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5 truncate">
                  <span className="min-w-0 truncate">
                    {nextFollowUp
                      ? format(new Date(nextFollowUp.dueAt), "dd MMM · HH:mm")
                      : lead.nextFollowUpAt
                        ? format(new Date(lead.nextFollowUpAt), "dd MMM · HH:mm")
                        : "Not scheduled"}
                  </span>
                  {followUpOverduePill ? (
                    <span className="shrink-0 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                      Overdue
                    </span>
                  ) : null}
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 transition-transform ${
                    followOpen ? "rotate-180" : ""
                  }`}
                  strokeWidth={1.75}
                />
              </button>
            </div>
          </div>

          {quotesOpen ? (
            <div className="mt-3 max-w-full space-y-1 border-t border-dark-primary/8 pt-3">
              {lead.quotes.length ? (
                lead.quotes.map((q) => (
                  <Link
                    key={q.id}
                    href={`/quotes/${q.id}`}
                    title={leadQuoteLabel(q)}
                    className="flex items-baseline justify-between gap-3 py-1.5 text-sm hover:underline"
                  >
                    <span className="min-w-0 whitespace-normal break-words text-dark-primary">
                      {leadQuoteLabel(q)}
                      <span className="ml-2 text-mid-green">
                        {q.status.replaceAll("_", " ")}
                      </span>
                    </span>
                    <span className="shrink-0 text-mid-green">
                      {formatMoney(q.grandTotal)}
                    </span>
                  </Link>
                ))
              ) : (
                <p className="py-1 text-sm text-mid-green">No quotations yet.</p>
              )}
              {negotiationQuotes[0]?.messages?.[0] ? (
                <p className="mt-1 line-clamp-2 text-sm text-amber-900/90">
                  {negotiationQuotes[0].messages[0].body.trim() ||
                    negotiationQuotes[0].messages[0].subject}
                </p>
              ) : null}
            </div>
          ) : null}

          {followOpen ? (
            <div className="mt-3 space-y-2 border-t border-dark-primary/8 pt-3">
              {lead.followUps.slice(0, 5).map((f) => {
                const open = f.status === "PENDING" || f.status === "OVERDUE";
                const rowBusy = isLeadFollowUpRowBusy(followBusy, f.id);
                const persisting =
                  persistingFollowUpIds.has(f.id) || queuedCompleteIds.has(f.id);
                const completeDisabled = rowBusy || persisting;
                return (
                  <div
                    key={f.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm"
                  >
                    <p className="min-w-0 truncate text-dark-primary">
                      {f.title || f.type}
                      {!open ? (
                        <span className="ml-1 text-xs text-mid-green">· done</span>
                      ) : null}
                    </p>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-mid-green">
                        {format(new Date(f.dueAt), "dd MMM HH:mm")}
                      </span>
                      {open ? (
                        <button
                          type="button"
                          disabled={completeDisabled}
                          onClick={() => void completeFollowUp(f.id)}
                          className="text-xs font-medium text-mid-green hover:underline disabled:opacity-50"
                        >
                          {persisting && !isLeadFollowUpActionBusy(followBusy, f.id, "complete")
                            ? "Saving…"
                            : leadFollowUpActionButtonLabel(
                                "complete",
                                followBusy,
                                f.id
                              )}
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
              <select
                value={followType}
                onChange={(e) => setFollowType(e.target.value)}
                className="h-10 w-full border-0 border-b border-dark-primary/15 bg-transparent px-0 text-sm outline-none"
              >
                <option value="CALL">Call</option>
                <option value="EMAIL">Email</option>
                <option value="MEETING">Meeting</option>
                <option value="TASK">Task</option>
              </select>
              <input
                value={followTitle}
                onChange={(e) => setFollowTitle(e.target.value)}
                placeholder="Title / notes"
                className="h-10 w-full border-0 border-b border-dark-primary/15 bg-transparent px-0 text-sm outline-none"
              />
              <DateTimePicker
                id="drawer-follow-due"
                value={followDue}
                onChange={setFollowDue}
              />
              {followDueFutureError ? (
                <p className="text-xs text-red-700" role="alert">
                  {followDueFutureError}
                </p>
              ) : null}
              <button
                type="button"
                disabled={Boolean(followDueFutureError) || schedulingFollowUp}
                onClick={() => void scheduleFollowUp()}
                className="text-sm font-medium text-mid-green hover:text-dark-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                {schedulingFollowUp ? "Scheduling…" : "Schedule follow-up"}
              </button>
            </div>
          ) : null}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <div className="space-y-5">
              {fetchFailedNon404 ? (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
                  role="alert"
                >
                  <p className="min-w-0">
                    Full lead details could not be loaded. Showing list snapshot.
                  </p>
                  <button
                    type="button"
                    onClick={() => void refetch()}
                    className="shrink-0 rounded-md bg-red-900/10 px-2.5 py-1 text-xs font-semibold text-red-950 hover:bg-red-900/15"
                  >
                    Retry
                  </button>
                </div>
              ) : null}
              {lead.intakeKind === "JUNK" || lead.intakeKind === "SKIPPED" ? (
                <div className="border-l-2 border-amber-500 pl-3 text-sm text-amber-900">
                  <p className="font-medium">
                    Stored as {LEAD_INTAKE_LABELS[lead.intakeKind].toLowerCase()}
                  </p>
                  <p className="mt-0.5 text-amber-800/90">
                    {lead.junkReason ||
                      lead.disqualifyReason ||
                      "Not treated as a product requirement."}
                  </p>
                </div>
              ) : null}

              {/* Requirement — the focus of the drawer */}
              <section>
                <div className="flex items-end justify-between gap-3">
                  <h3 className="text-base font-semibold text-dark-primary">
                    Requirement
                  </h3>
                  {lead.customerPhone ? (
                    <a
                      href={`tel:${lead.customerPhone}`}
                      className="text-sm font-medium text-mid-green hover:underline"
                    >
                      Call {lead.customerPhone}
                    </a>
                  ) : null}
                </div>
                {shouldShowLeadRequirementSubject(lead.subject, lead.rawText) ? (
                  <p className="mt-2 text-sm font-medium text-dark-primary">
                    {lead.subject}
                  </p>
                ) : null}
                {requirementQtyPill ? (
                  <span className="mt-2 inline-flex rounded-full bg-dark-secondary/[0.08] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-dark-primary">
                    {requirementQtyPill}
                  </span>
                ) : null}
                <textarea
                  defaultValue={requirementDisplayRawText}
                  key={`rq-${lead.id}-${requirementDisplayRawText.slice(0, 24)}`}
                  rows={8}
                  onBlur={(e) => {
                    blurFieldSave(
                      "rawText",
                      e.target.value,
                      requirementDisplayRawText
                    );
                  }}
                  className="mt-3 w-full min-w-0 resize-y rounded-none border-0 border-b border-dark-primary/15 bg-transparent px-0 py-2 text-[15px] leading-relaxed break-words text-dark-primary [overflow-wrap:anywhere] outline-none focus:border-mid-green"
                  placeholder="Customer requirement…"
                />
                <p className="mt-1.5 text-xs text-mid-green/80">
                  {LEAD_CHANNEL_LABELS[
                    lead.channel as keyof typeof LEAD_CHANNEL_LABELS
                  ] || lead.channel}
                  {" · "}
                  {formatDistanceToNowStrict(new Date(lead.createdAt), {
                    addSuffix: true,
                  })}
                </p>
              </section>

              <section>
                <h3 className="text-base font-semibold text-dark-primary">
                  Contact & pipeline
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="text-sm text-mid-green">
                    Company
                    <input
                      defaultValue={lead.customerCompany}
                      key={`co-${lead.id}-${lead.customerCompany}`}
                      onBlur={(e) => {
                        blurFieldSave(
                          "customerCompany",
                          e.target.value,
                          lead.customerCompany
                        );
                      }}
                      className="mt-1 h-11 w-full border-0 border-b border-dark-primary/15 bg-transparent px-0 text-base text-dark-primary outline-none focus:border-mid-green"
                    />
                  </label>
                  <label className="text-sm text-mid-green">
                    Contact
                    <input
                      defaultValue={lead.customerName}
                      key={`nm-${lead.id}-${lead.customerName}-${customerNameFieldKey}`}
                      onChange={() => {
                        if (customerNameError) setCustomerNameError("");
                      }}
                      onBlur={(e) => {
                        blurFieldSave(
                          "customerName",
                          e.target.value,
                          lead.customerName
                        );
                      }}
                      aria-invalid={customerNameError ? true : undefined}
                      className={
                        customerNameError
                          ? "mt-1 h-11 w-full border-0 border-b border-red-500/70 bg-transparent px-0 text-base text-dark-primary outline-none focus:border-red-500"
                          : "mt-1 h-11 w-full border-0 border-b border-dark-primary/15 bg-transparent px-0 text-base text-dark-primary outline-none focus:border-mid-green"
                      }
                    />
                    {customerNameError ? (
                      <span className="mt-1 block text-[11px] text-red-600" role="alert">
                        {customerNameError}
                      </span>
                    ) : null}
                  </label>
                  <label className="text-sm text-mid-green">
                    Email
                    <input
                      defaultValue={lead.customerEmail}
                      key={`em-${lead.id}-${lead.customerEmail}`}
                      onChange={() => {
                        if (emailError) setEmailError("");
                      }}
                      onBlur={(e) => {
                        blurFieldSave(
                          "customerEmail",
                          e.target.value,
                          lead.customerEmail
                        );
                      }}
                      aria-invalid={emailError ? true : undefined}
                      className={
                        emailError
                          ? "mt-1 h-11 w-full border-0 border-b border-red-500/70 bg-transparent px-0 text-base text-dark-primary outline-none focus:border-red-500"
                          : "mt-1 h-11 w-full border-0 border-b border-dark-primary/15 bg-transparent px-0 text-base text-dark-primary outline-none focus:border-mid-green"
                      }
                    />
                    {emailError ? (
                      <span className="mt-1 block text-[11px] text-red-600" role="alert">
                        {emailError}
                      </span>
                    ) : null}
                  </label>
                  <label className="text-sm text-mid-green">
                    Phone
                    <input
                      defaultValue={lead.customerPhone}
                      key={`ph-${lead.id}-${lead.customerPhone}`}
                      onChange={() => {
                        if (phoneError) setPhoneError("");
                      }}
                      onBlur={(e) => {
                        blurFieldSave(
                          "customerPhone",
                          e.target.value,
                          lead.customerPhone
                        );
                      }}
                      aria-invalid={phoneError ? true : undefined}
                      className={
                        phoneError
                          ? "mt-1 h-11 w-full border-0 border-b border-red-500/70 bg-transparent px-0 text-base text-dark-primary outline-none focus:border-red-500"
                          : "mt-1 h-11 w-full border-0 border-b border-dark-primary/15 bg-transparent px-0 text-base text-dark-primary outline-none focus:border-mid-green"
                      }
                    />
                    {phoneError ? (
                      <span className="mt-1 block text-[11px] text-red-600" role="alert">
                        {phoneError}
                      </span>
                    ) : null}
                  </label>
                  <label className="text-sm text-mid-green">
                    Owner
                    {perms.canAssignLeads ? (
                      <LeadOwnerPicker
                        value={lead.assignedTo?.id || ""}
                        users={users}
                        current={lead.assignedTo}
                        ariaLabel="Owner"
                        variant="field"
                        onChange={(userId) =>
                          void patch({ assignedToUserId: userId })
                        }
                      />
                    ) : (
                      <p className="mt-1 text-base text-dark-primary">
                        {leadOwnerLabel(lead.assignedTo)}
                      </p>
                    )}
                  </label>
                  <label className="text-sm text-mid-green">
                    Stage
                    <select
                      value={lead.leadStage}
                      disabled={saving}
                      onChange={(e) => void changeStage(e.target.value)}
                      className="mt-1 h-11 w-full border-0 border-b border-dark-primary/15 bg-transparent px-0 text-base outline-none focus:border-mid-green"
                    >
                      {LEAD_STAGES.map((s) => (
                        <option key={s} value={s}>
                          {LEAD_STAGE_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm text-mid-green">
                    Priority
                    <select
                      value={lead.priority}
                      disabled={saving}
                      onChange={(e) => void patch({ priority: e.target.value })}
                      className="mt-1 h-11 w-full border-0 border-b border-dark-primary/15 bg-transparent px-0 text-base outline-none focus:border-mid-green"
                    >
                      {LEAD_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {LEAD_PRIORITY_LABELS[p]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {(lead.leadStage === "DISQUALIFIED" ||
                    lead.leadStage === "DEAL_LOST") && (
                    <label className="text-sm text-mid-green sm:col-span-2">
                      Stage reason (for next change)
                      <input
                        value={stageReason}
                        onChange={(e) => setStageReason(e.target.value)}
                        className="mt-1 h-11 w-full border-0 border-b border-dark-primary/15 bg-transparent px-0 text-base outline-none focus:border-mid-green"
                      />
                    </label>
                  )}
                </div>
              </section>

              {hasExtractedRfq ? (
                <DrawerCollapse
                  title="Extracted RFQ"
                  meta={
                    [
                      confidence != null ? `${confidence}%` : null,
                      formatLeadExtractedRfqLineCount(rfqLineCount),
                      categoryLabel || null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || undefined
                  }
                  open={rfqOpen}
                  onToggle={() => setRfqOpen((v) => !v)}
                >
                  {lead.subject ? (
                    <p className="text-xs text-mid-green">
                      <span className="font-medium text-dark-primary">
                        Subject:{" "}
                      </span>
                      {lead.subject}
                    </p>
                  ) : null}
                  {categoryLabel ? (
                    <p className="mt-1 text-xs text-mid-green">
                      <span className="font-medium text-dark-primary">
                        Category:{" "}
                      </span>
                      {categoryLabel}
                    </p>
                  ) : null}
                  {rfqSummary ? (
                    <p className="mt-2 text-xs leading-relaxed text-dark-primary">
                      {rfqSummary}
                    </p>
                  ) : null}
                  {lead.parseError ? (
                    <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                      Parse note: {userFacingParseError(lead.parseError)}
                    </p>
                  ) : null}
                  {rfqItems.length ? (
                    <div className="mt-2 space-y-2">
                      {rfqItems.map((item) => (
                        <div
                          key={`${item.lineNumber}-${item.description}`}
                          className="rounded-lg bg-dark-secondary/[0.04] px-2.5 py-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium text-dark-primary">
                              <span className="mr-1.5 text-[10px] font-semibold uppercase tracking-wide text-mid-green">
                                #{item.lineNumber}
                              </span>
                              {item.description}
                            </p>
                            <p className="shrink-0 text-xs font-medium tabular-nums text-dark-primary">
                              {item.quantity} {item.unit}
                            </p>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-mid-green">
                            {item.brand ? <span>Brand: {item.brand}</span> : null}
                            {item.model ? <span>Model: {item.model}</span> : null}
                            {item.category ? (
                              <span>Cat: {item.category}</span>
                            ) : null}
                            {item.code ? <span>Code: {item.code}</span> : null}
                          </div>
                          {item.extraNotes ? (
                            <p className="mt-1 text-[11px] text-mid-green">
                              {item.extraNotes}
                            </p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-mid-green">
                      No structured line items — see requirement above.
                    </p>
                  )}
                </DrawerCollapse>
              ) : null}

              <DrawerCollapse
                title="Activity"
                meta={
                  isPlaceholderData
                    ? "Loading…"
                    : lead.activities.length
                      ? `${lead.activities.length} recent`
                      : "None yet"
                }
                open={activityOpen}
                onToggle={() => setActivityOpen((v) => !v)}
              >
                <div className="flex gap-2">
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Add a note…"
                    className="h-9 flex-1 rounded-lg bg-dark-secondary/[0.05] px-3 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => void addNote()}
                    className="rounded-full bg-dark-secondary/10 px-3 text-sm"
                  >
                    Add
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  {lead.activities.slice(0, 8).map((a) => (
                    <div
                      key={a.id}
                      className="border-l-2 border-mid-green/30 pl-2 text-xs"
                    >
                      <p className="font-medium text-dark-primary">
                        {a.title || a.type}
                        {activityActorSuffix(
                          a as { actor?: { name?: string | null; email?: string | null } }
                        )}
                      </p>
                      {a.body ? (
                        <p className="mt-0.5 line-clamp-2 text-mid-green">
                          {a.body}
                        </p>
                      ) : null}
                      <p className="mt-0.5 text-[10px] text-mid-green/80">
                        {formatDistanceToNowStrict(new Date(a.createdAt), {
                          addSuffix: true,
                        })}
                      </p>
                    </div>
                  ))}
                  {!lead.activities.length ? (
                    <p className="text-xs text-mid-green">No activity yet.</p>
                  ) : null}
                </div>
              </DrawerCollapse>
            </div>
        </div>
          </>
        ) : null}
      </aside>
    </div>
  );
}
