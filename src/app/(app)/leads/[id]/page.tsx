"use client";

import Link from "next/link";
import { SectionNotFound } from "@/components/section-not-found";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { format, formatDistanceToNowStrict } from "date-fns";
import type { LeadStage } from "@prisma/client";
import { LeadOwnerPicker } from "@/components/leads/lead-owner-picker";
import {
  continueQuoteTarget,
  leadOwnerLabel,
} from "@/components/leads/leads-workbench-helpers";
import {
  parseLocalDateTimeValue,
  toLocalDateTimeValue,
} from "@/components/ui/date-time-picker";
import { LeadStageProcess } from "@/components/leads/lead-stage-process";
import { parseLeadExpectedValueInput } from "@/lib/leads/expected-value";
import { useToast } from "@/components/app-toast";
import { useCrmPermissions } from "@/lib/access/client";
import { useSession } from "next-auth/react";
import { leadActivityActorFromUser } from "@/lib/leads/activity-actor";
import {
  LEAD_CHANNEL_LABELS,
  LEAD_INTAKE_LABELS,
  LEAD_PRIORITIES,
  LEAD_PRIORITY_LABELS,
  LEAD_STAGE_LABELS,
} from "@/lib/leads/constants";
import { followUpScheduledTimelineTitle } from "@/lib/leads/follow-up-timeline";
import {
  partitionLeadFollowUps,
  sortLeadFollowUps,
} from "@/lib/leads/sort-lead-follow-ups";
import {
  CONVERT_QUOTE_FAILED_MESSAGE,
  userFacingConvertQuoteError,
} from "@/lib/fetch-error";
import { leadRequirementRawTextForDisplay } from "@/lib/leads/extracted-rfq-display";
import {
  isLeadFollowUpActionBusy,
  isLeadFollowUpRowBusy,
  leadCreateQuoteButtonLabel,
  leadFollowUpActionButtonLabel,
  type LeadFollowUpAction,
  type LeadFollowUpBusyState,
} from "@/lib/leads/follow-up-action-ui";
import { parseScheduleFollowUpDueInput, minLocalDateTimeInputValue } from "@/lib/leads/schedule-follow-up-input";
import { formatMoney } from "@/lib/accounting/money";
import { useFutureDateTimeField } from "@/lib/datetime/use-future-datetime-field";
import { leadEmailFieldError } from "@/lib/lead-email";
import { leadPhoneFieldError } from "@/lib/lead-phone";
import {
  leadContactBlurSaveIntent,
  parseLeadPatchFieldErrors,
  type LeadContactBlurField,
} from "@/lib/lead-contact-field-blur";

type LeadDetail = {
  id: string;
  leadNumber: string;
  channel: string;
  subject: string;
  rawText: string;
  parsedSpecs?: unknown | null;
  customerName: string;
  customerCompany: string;
  customerEmail: string;
  customerPhone: string;
  category: string;
  parsedCategory: string | null;
  leadStage: string;
  priority: string;
  intakeKind: "REQUIREMENT" | "JUNK" | "SKIPPED";
  junkReason: string;
  stageDetail: string;
  expectedValue: string | number | null;
  expectedClosureAt: string | null;
  nextFollowUpAt: string | null;
  slaDueAt: string | null;
  referralSource: string;
  disqualifyReason: string;
  lostReason: string;
  createdAt: string;
  assignedTo: { id: string; name: string; email: string } | null;
  party: {
    id: string;
    legalName: string;
    gstin: string | null;
    email: string | null;
    phone: string | null;
    addresses: {
      type: string;
      addressLine1: string;
      city: string;
      state: string;
      postalCode: string;
    }[];
    contacts: { name: string; email: string; phone: string; isPrimary: boolean }[];
  } | null;
  quotes: {
    id: string;
    quoteNumber: string;
    status: string;
    grandTotal: string | number;
    version: number;
    createdAt: string;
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
    proformaInvoices: {
      id: string;
      number: string;
      status: string;
      total: string | number;
    }[];
  }[];
  invoices: {
    id: string;
    number: string;
    status: string;
    total: string | number;
    createdAt: string;
  }[];
  activities: {
    id: string;
    type: string;
    title: string;
    body: string;
    createdAt: string;
    actor: { name: string; email: string } | null;
  }[];
  followUps: {
    id: string;
    type: string;
    status: string;
    dueAt: string;
    completedAt?: string | null;
    updatedAt?: string | null;
    title: string;
    notes: string;
  }[];
  stageHistory: {
    id: string;
    fromStage: string | null;
    toStage: string;
    reason: string;
    createdAt: string;
    actor: { name: string } | null;
  }[];
  messages: { id: string; direction: string; body: string; createdAt: string }[];
};

type User = { id: string; name: string; email: string };


export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const perms = useCrmPermissions();
  const { data: session } = useSession();
  const router = useRouter();
  const id = params.id;
  const [lead, setLead] = useState<LeadDetail | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [creatingQuote, setCreatingQuote] = useState(false);
  const [note, setNote] = useState("");
  const [followTitle, setFollowTitle] = useState("");
  const [followDue, setFollowDue] = useState("");
  const [followType, setFollowType] = useState("CALL");
  const [stageReason, setStageReason] = useState("");
  const [rescheduleFor, setRescheduleFor] = useState<string | null>(null);
  const [rescheduleDue, setRescheduleDue] = useState("");
  const [followBusy, setFollowBusy] = useState<LeadFollowUpBusyState>(null);
  const [schedulingFollowUp, setSchedulingFollowUp] = useState(false);
  const [followScheduleError, setFollowScheduleError] = useState("");
  const followDueFutureError = useFutureDateTimeField(followDue, Boolean(followDue));
  const [customerEmailDraft, setCustomerEmailDraft] = useState("");
  const [customerPhoneDraft, setCustomerPhoneDraft] = useState("");
  const [emailError, setEmailError] = useState("");
  const [customerNameError, setCustomerNameError] = useState("");
  const [customerNameFieldKey, setCustomerNameFieldKey] = useState(0);
  const [phoneError, setPhoneError] = useState("");
  const { toast } = useToast();

  const requirementDisplayRawText = useMemo(
    () => (lead ? leadRequirementRawTextForDisplay(lead) : ""),
    [lead]
  );

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    try {
      const [leadRes, usersRes] = await Promise.all([
        fetch(`/api/leads/${id}`),
        fetch("/api/leads/users"),
      ]);
      if (leadRes.status === 404) {
        setLead(null);
        setCustomerEmailDraft("");
        setCustomerPhoneDraft("");
        setEmailError("");
        setPhoneError("");
        setCustomerNameError("");
        return;
      }
      const data = (await leadRes.json()) as LeadDetail;
      if (Array.isArray(data.followUps)) {
        data.followUps = sortLeadFollowUps(data.followUps);
      }
      setLead(data);
      setCustomerEmailDraft(data.customerEmail);
      setCustomerPhoneDraft(data.customerPhone);
      setEmailError("");
      setPhoneError("");
      setCustomerNameError("");
      const u = await usersRes.json();
      setUsers(Array.isArray(u.items) ? u.items : []);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function patch(body: Record<string, unknown>) {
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
    } else {
      setSaving(true);
    }
    try {
      const res = await fetch(`/api/leads/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        if (assignmentOnly) {
          setLead((prev) =>
            prev ? { ...prev, assignedTo: previousAssignedTo } : prev
          );
        }
        const data = (await res.json().catch(() => ({}))) as {
          error?: string | { fieldErrors?: Record<string, string[]> };
          fieldErrors?: Record<string, string[]>;
        };
        const parsed = parseLeadPatchFieldErrors(data);
        if (parsed.customerEmail) setEmailError(parsed.customerEmail);
        if (parsed.customerPhone) setPhoneError(parsed.customerPhone);
        if (parsed.customerName) {
          setCustomerNameError(parsed.customerName);
          setCustomerNameFieldKey((k) => k + 1);
        }
        const patchingEmail = "customerEmail" in body;
        const patchingPhone = "customerPhone" in body;
        const patchingName = "customerName" in body;
        if (patchingEmail || patchingPhone || patchingName) {
          if (patchingEmail && !parsed.customerEmail && parsed.generic) {
            setEmailError(`${parsed.generic} (not saved)`);
          }
          if (patchingPhone && !parsed.customerPhone && parsed.generic) {
            setPhoneError(`${parsed.generic} (not saved)`);
          }
          if (patchingName && !parsed.customerName && parsed.generic) {
            setCustomerNameError(`${parsed.generic} (not saved)`);
            setCustomerNameFieldKey((k) => k + 1);
          }
          return;
        }
        if (parsed.generic) {
          window.alert(parsed.generic);
        }
        return;
      }
      if (assignmentOnly) {
        const updated = (await res.json()) as {
          assignedTo?: User | null;
        };
        if (updated.assignedTo !== undefined) {
          setLead((prev) =>
            prev ? { ...prev, assignedTo: updated.assignedTo ?? null } : prev
          );
        }
        return;
      }
      await load();
    } catch {
      if (assignmentOnly) {
        setLead((prev) =>
          prev ? { ...prev, assignedTo: previousAssignedTo } : prev
        );
      }
    } finally {
      if (!assignmentOnly) setSaving(false);
    }
  }

  function onContactDraftChange(field: LeadContactBlurField, value: string) {
    if (field === "customerEmail") setCustomerEmailDraft(value);
    else setCustomerPhoneDraft(value);
    const trimmed = value.trim();
    const err =
      field === "customerEmail"
        ? leadEmailFieldError(trimmed)
        : leadPhoneFieldError(trimmed);
    if (field === "customerEmail" && emailError && !err) setEmailError("");
    if (field === "customerPhone" && phoneError && !err) setPhoneError("");
  }

  function blurContactFieldSave(field: LeadContactBlurField) {
    if (!lead) return;
    const value =
      field === "customerEmail" ? customerEmailDraft : customerPhoneDraft;
    const previous =
      field === "customerEmail" ? lead.customerEmail : lead.customerPhone;
    const intent = leadContactBlurSaveIntent(field, value, previous);
    if (intent.action === "noop_clear_error") {
      if (field === "customerEmail") setEmailError("");
      else setPhoneError("");
      return;
    }
    if (intent.action === "reject") {
      if (field === "customerEmail") setEmailError(intent.error);
      else setPhoneError(intent.error);
      resetContactDraft(field);
      return;
    }
    if (field === "customerEmail") setEmailError("");
    else setPhoneError("");
    void patch({ [field]: intent.value });
  }

  function resetContactDraft(field: LeadContactBlurField) {
    if (!lead) return;
    if (field === "customerEmail") {
      setCustomerEmailDraft(lead.customerEmail);
      setEmailError("");
    } else {
      setCustomerPhoneDraft(lead.customerPhone);
      setPhoneError("");
    }
  }

  async function changeStage(toStage: string) {
    const needsReason = toStage === "DISQUALIFIED" || toStage === "DEAL_LOST";
    const reason =
      needsReason
        ? stageReason.trim() ||
          window.prompt("Reason (required):") ||
          ""
        : stageReason.trim();
    if (needsReason && !reason) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/leads/${id}/stage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toStage, reason }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        window.alert(data.error || "Stage change failed");
        return;
      }
      setStageReason("");
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function addNote() {
    if (!note.trim()) return;
    await fetch(`/api/leads/${id}/activities`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: note.trim() }),
    });
    setNote("");
    await load();
  }

  async function updateFollowUp(
    followUpId: string,
    body: { action: LeadFollowUpAction } & Record<string, unknown>
  ) {
    setFollowBusy({ id: followUpId, action: body.action });
    try {
      const res = await fetch(`/api/leads/${id}/follow-ups`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ followUpId, ...body }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const message =
          typeof data.error === "string" ? data.error : "Could not update follow-up";
        toast(message, "error");
        await load({ silent: true });
        return;
      }
      setRescheduleFor(null);
      setRescheduleDue("");
      if (body.action === "complete") toast("Follow-up marked complete");
      else if (body.action === "reschedule") toast("Follow-up rescheduled");
      else if (body.action === "cancel") toast("Follow-up cancelled", "info");
      await load({ silent: true });
    } finally {
      setFollowBusy(null);
    }
  }

  async function scheduleFollowUp() {
    if (!followDue || schedulingFollowUp) return;
    const parsed = parseScheduleFollowUpDueInput(followDue);
    if (!parsed.ok) {
      setFollowScheduleError(parsed.message);
      return;
    }
    if (followDueFutureError) {
      setFollowScheduleError(followDueFutureError);
      return;
    }
    const { due, dueIso } = parsed;
    setFollowScheduleError("");
    const optimisticId = `optimistic-schedule-${Date.now()}`;
    const leadBeforeOptimistic = lead;
    setSchedulingFollowUp(true);
    setLead((prev) =>
      prev
        ? {
            ...prev,
            nextFollowUpAt: dueIso,
            followUps: sortLeadFollowUps([
              {
                id: optimisticId,
                type: followType,
                status: "PENDING",
                dueAt: dueIso,
                title: followTitle,
                notes: "",
              },
              ...prev.followUps,
            ]),
            activities: [
              {
                id: `optimistic-activity-${optimisticId}`,
                type: "FOLLOW_UP_SCHEDULED",
                title: followUpScheduledTimelineTitle(
                  followType,
                  due,
                  followTitle
                ),
                body: "",
                createdAt: new Date().toISOString(),
                actor: leadActivityActorFromUser(session?.user),
              },
              ...prev.activities,
            ],
          }
        : prev
    );
    try {
      const res = await fetch(`/api/leads/${id}/follow-ups`, {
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
        const message =
          typeof data.error === "string"
            ? data.error
            : "Could not schedule follow-up";
        setFollowScheduleError(message);
        setLead(leadBeforeOptimistic);
        return;
      }
      setFollowTitle("");
      setFollowDue("");
      toast("Follow-up scheduled");
      await load({ silent: true });
    } finally {
      setSchedulingFollowUp(false);
    }
  }

  async function createQuote() {
    setCreatingQuote(true);
    try {
      const res = await fetch(`/api/rfqs/${id}/convert-quote`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        error?: string;
      };
      if (!res.ok) {
        window.alert(userFacingConvertQuoteError(data.error));
        return;
      }
      if (data.id) {
        router.push(`/quotes/${data.id}`);
        return;
      }
      window.alert(CONVERT_QUOTE_FAILED_MESSAGE);
      await load();
    } catch {
      window.alert(CONVERT_QUOTE_FAILED_MESSAGE);
    } finally {
      setCreatingQuote(false);
    }
  }

  async function promoteFromJunk() {
    setSaving(true);
    try {
      const res = await fetch(`/api/leads/${id}/promote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(data.error || "Could not promote");
        return;
      }
      await load();
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="p-4 text-sm text-mid-green">Loading lead…</p>;
  }
  if (!lead) {
    return (
      <SectionNotFound
        title="Lead not found"
        backHref="/leads"
        backLabel="Back to leads"
      />
    );
  }

  const { active: activeFollowUps, history: historyFollowUps } =
    partitionLeadFollowUps(lead.followUps);

  function renderFollowUpRow(
    f: LeadDetail["followUps"][number],
    opts?: { muted?: boolean }
  ) {
    const open = f.status === "PENDING" || f.status === "OVERDUE";
    const completeBusy = isLeadFollowUpActionBusy(followBusy, f.id, "complete");
    const rescheduleBusy = isLeadFollowUpActionBusy(followBusy, f.id, "reschedule");
    const cancelBusy = isLeadFollowUpActionBusy(followBusy, f.id, "cancel");
    const rowBusy = isLeadFollowUpRowBusy(followBusy, f.id);
    return (
      <div
        key={f.id}
        className={`rounded-lg px-3 py-2 text-xs ${
          opts?.muted
            ? "bg-dark-secondary/[0.02] text-mid-green/90"
            : "bg-dark-secondary/[0.04]"
        }`}
      >
        <div className="flex justify-between gap-2">
          <span className="font-medium">
            {f.type} · {f.status}
          </span>
          <span>{format(new Date(f.dueAt), "dd MMM HH:mm")}</span>
        </div>
        <p className="mt-1 min-w-0 break-words text-mid-green [overflow-wrap:anywhere]">
          {f.title || f.notes}
        </p>
        {open ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={completeBusy}
              onClick={() => void updateFollowUp(f.id, { action: "complete" })}
              className="font-medium text-mid-green hover:underline disabled:opacity-50"
            >
              {leadFollowUpActionButtonLabel("complete", followBusy, f.id)}
            </button>
            <button
              type="button"
              disabled={rowBusy}
              onClick={() => {
                setRescheduleFor((current) => (current === f.id ? null : f.id));
                const due = new Date(f.dueAt);
                setRescheduleDue(
                  Number.isNaN(due.getTime()) ? "" : toLocalDateTimeValue(due)
                );
              }}
              className="font-medium text-dark-primary hover:underline disabled:opacity-50"
            >
              Reschedule
            </button>
            <button
              type="button"
              disabled={cancelBusy}
              onClick={() => {
                if (!window.confirm("Cancel this follow-up?")) return;
                void updateFollowUp(f.id, { action: "cancel" });
              }}
              className="font-medium text-red-700 hover:underline disabled:opacity-50"
            >
              {leadFollowUpActionButtonLabel("cancel", followBusy, f.id)}
            </button>
          </div>
        ) : null}
        {open && rescheduleFor === f.id ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              type="datetime-local"
              value={rescheduleDue}
              onChange={(e) => setRescheduleDue(e.target.value)}
              className="h-8 rounded-lg bg-white px-2 text-xs"
            />
            <button
              type="button"
              disabled={rescheduleBusy || !rescheduleDue}
              onClick={() => {
                const due = parseLocalDateTimeValue(rescheduleDue);
                if (!due) return;
                void updateFollowUp(f.id, {
                  action: "reschedule",
                  dueAt: due.toISOString(),
                });
              }}
              className="rounded-full bg-dark-primary px-2 py-1 text-[11px] text-background disabled:opacity-50"
            >
              {leadFollowUpActionButtonLabel("reschedule", followBusy, f.id)}
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold text-dark-primary">
              {lead.customerCompany || lead.customerName || "Lead"}
            </h1>
            <span className="rounded-full bg-dark-secondary/8 px-2 py-0.5 text-xs">
              {lead.leadNumber}
            </span>
            <span className="rounded-full bg-mid-green/15 px-2 py-0.5 text-xs text-mid-green">
              {LEAD_STAGE_LABELS[lead.leadStage as keyof typeof LEAD_STAGE_LABELS]}
            </span>
            {perms.canAssignLeads ? (
              <LeadOwnerPicker
                value={lead.assignedTo?.id || ""}
                users={users}
                current={lead.assignedTo}
                ariaLabel="Owner"
                variant="header"
                onChange={(userId) =>
                  void patch({ assignedToUserId: userId })
                }
              />
            ) : (
              <span className="rounded-full bg-dark-secondary/8 px-2 py-0.5 text-xs text-dark-primary">
                {leadOwnerLabel(lead.assignedTo)}
              </span>
            )}
            {lead.intakeKind && lead.intakeKind !== "REQUIREMENT" ? (
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  lead.intakeKind === "JUNK"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {LEAD_INTAKE_LABELS[lead.intakeKind]}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-mid-green">
            {LEAD_CHANNEL_LABELS[lead.channel as keyof typeof LEAD_CHANNEL_LABELS] ||
              lead.channel}
            {" · "}
            created {formatDistanceToNowStrict(new Date(lead.createdAt), { addSuffix: true })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(() => {
            const resume = continueQuoteTarget(lead.quotes);
            if (!resume) return null;
            return (
              <Link
                href={`/quotes/${resume.id}`}
                prefetch={false}
                className="rounded-full bg-mid-green px-3 py-1.5 text-sm font-medium text-white"
              >
                Continue quote
              </Link>
            );
          })()}
          <Link
            href={`/rfq/${lead.id}`}
            prefetch={false}
            className="rounded-full bg-dark-secondary/8 px-3 py-1.5 text-sm"
          >
            Open RFQ
          </Link>
          {lead.customerPhone ? (
            <a
              href={`tel:${lead.customerPhone}`}
              className="rounded-full bg-dark-secondary/8 px-3 py-1.5 text-sm"
            >
              Call
            </a>
          ) : null}
          {lead.intakeKind === "JUNK" || lead.intakeKind === "SKIPPED" ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void promoteFromJunk()}
              className="rounded-full bg-amber-600 px-3 py-1.5 text-sm font-medium text-white"
            >
              Promote to lead
            </button>
          ) : continueQuoteTarget(lead.quotes) ? null : (
            <button
              type="button"
              disabled={creatingQuote}
              onClick={() => void createQuote()}
              className="rounded-full bg-mid-green px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
            >
              {leadCreateQuoteButtonLabel(creatingQuote, "page")}
            </button>
          )}
        </div>
      </div>

      {lead.intakeKind === "JUNK" || lead.intakeKind === "SKIPPED" ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-medium">
            Stored as {LEAD_INTAKE_LABELS[lead.intakeKind].toLowerCase()} for
            review
          </p>
          <p className="mt-0.5 text-amber-800/90">
            {lead.junkReason ||
              lead.disqualifyReason ||
              "Classifier did not treat this as a product requirement."}{" "}
            Promote if it is a real enquiry.
          </p>
        </div>
      ) : null}

      {(() => {
        const negotiationQuotes = lead.quotes.filter(
          (q) =>
            q.status === "UNDER_NEGOTIATION" ||
            q.status === "REVISED" ||
            q.needsAssistance ||
            Boolean(q.lastBuyerReplyAt) ||
            (q.messages && q.messages.length > 0)
        );
        if (
          lead.leadStage !== "NEGOTIATION" &&
          negotiationQuotes.length === 0
        ) {
          return null;
        }
        const quotes =
          negotiationQuotes.length > 0 ? negotiationQuotes : lead.quotes;
        return (
          <section className="rounded-2xl border border-amber-200/80 bg-amber-50/60 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-dark-primary">
                  Negotiation
                </h2>
                <p className="mt-0.5 text-xs text-mid-green">
                  Buyer replies and quote thread for this lead
                </p>
              </div>
            </div>
            <div className="mt-3 space-y-3">
              {quotes.length === 0 ? (
                <p className="text-sm text-mid-green">
                  Lead is in Negotiation, but no quotation thread is linked yet.
                </p>
              ) : (
                quotes.map((q) => {
                  const latestIn = q.messages?.[0];
                  const analysis =
                    latestIn?.analysis &&
                    typeof latestIn.analysis === "object"
                      ? (latestIn.analysis as {
                          summary?: string;
                          counterPrice?: number | null;
                        })
                      : null;
                  return (
                    <div
                      key={q.id}
                      className="rounded-xl border border-amber-200/70 bg-white/80 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/quotes/${q.id}`}
                            className="text-sm font-semibold text-dark-primary hover:underline"
                          >
                            {q.quoteNumber}
                          </Link>
                          <span className="rounded-full bg-dark-secondary/10 px-2 py-0.5 text-[11px] font-medium text-dark-primary">
                            {q.status.replaceAll("_", " ")}
                          </span>
                          {q.needsAssistance ? (
                            <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[11px] font-medium text-amber-950">
                              Needs reply
                            </span>
                          ) : null}
                          {q.lastReplyIntent ? (
                            <span className="rounded-full bg-dark-secondary/8 px-2 py-0.5 text-[11px] text-mid-green">
                              {q.lastReplyIntent.replaceAll("_", " ").toLowerCase()}
                            </span>
                          ) : null}
                        </div>
                        <span className="text-sm font-medium text-dark-primary">
                          {formatMoney(q.grandTotal)}
                        </span>
                      </div>

                      {q.needsAssistance || q.assistanceReason || q.lastAnalysisSummary ? (
                        <p className="mt-2 text-sm text-amber-950/90">
                          {q.assistanceReason ||
                            q.lastAnalysisSummary ||
                            "Buyer reply needs a commercial decision."}
                        </p>
                      ) : null}

                      {latestIn ? (
                        <div className="mt-3 rounded-lg bg-dark-secondary/[0.04] px-3 py-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-mid-green">
                            <span>
                              Latest buyer reply
                              {latestIn.fromEmail ? ` · ${latestIn.fromEmail}` : ""}
                            </span>
                            <span>
                              {formatDistanceToNowStrict(new Date(latestIn.createdAt), {
                                addSuffix: true,
                              })}
                            </span>
                          </div>
                          <p className="mt-1 text-sm text-dark-primary whitespace-pre-wrap line-clamp-4">
                            {latestIn.body.trim() || latestIn.subject || "—"}
                          </p>
                          {analysis?.counterPrice != null &&
                          Number.isFinite(analysis.counterPrice) ? (
                            <p className="mt-1 text-xs font-medium text-mid-green">
                              Counter: {formatMoney(analysis.counterPrice)}
                            </p>
                          ) : null}
                        </div>
                      ) : q.lastBuyerReplyAt ? (
                        <p className="mt-2 text-xs text-mid-green">
                          Last buyer reply{" "}
                          {formatDistanceToNowStrict(new Date(q.lastBuyerReplyAt), {
                            addSuffix: true,
                          })}
                        </p>
                      ) : (
                        <p className="mt-2 text-xs text-mid-green">
                          No buyer reply captured on this quote yet.
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap gap-2">
                        <Link
                          href={`/quotes/${q.id}`}
                          className="rounded-full bg-mid-green px-3 py-1.5 text-xs font-medium text-background hover:bg-dark-secondary"
                        >
                          Open quote &amp; reply
                        </Link>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        );
      })()}

      <div className="grid min-w-0 gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="min-w-0 space-y-4">
          <section className="rounded-2xl border border-dark-primary/8 bg-white p-4">
            <h2 className="text-sm font-semibold">Customer / Company profile</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-mid-green">
                Company
                <input
                  defaultValue={lead.customerCompany}
                  onBlur={(e) => {
                    if (e.target.value !== lead.customerCompany) {
                      void patch({ customerCompany: e.target.value });
                    }
                  }}
                  className="mt-1 h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm text-dark-primary"
                />
              </label>
              <label className="text-xs text-mid-green">
                Contact person
                <input
                  defaultValue={lead.customerName}
                  key={`nm-${lead.id}-${lead.customerName}-${customerNameFieldKey}`}
                  onChange={() => {
                    if (customerNameError) setCustomerNameError("");
                  }}
                  onBlur={(e) => {
                    const intent = leadContactBlurSaveIntent(
                      "customerName",
                      e.target.value,
                      lead.customerName
                    );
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
                  }}
                  aria-invalid={customerNameError ? true : undefined}
                  className={
                    customerNameError
                      ? "mt-1 h-9 w-full rounded-lg border border-red-500/70 bg-dark-secondary/[0.05] px-3 text-sm text-dark-primary outline-none focus:border-red-500"
                      : "mt-1 h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm text-dark-primary"
                  }
                />
                {customerNameError ? (
                  <span className="mt-1 block text-[11px] text-red-600" role="alert">
                    {customerNameError}
                  </span>
                ) : null}
              </label>
              <label className="text-xs text-mid-green">
                Email
                <input
                  type="email"
                  value={customerEmailDraft}
                  onChange={(e) =>
                    onContactDraftChange("customerEmail", e.target.value)
                  }
                  onBlur={() => blurContactFieldSave("customerEmail")}
                  aria-invalid={emailError ? true : undefined}
                  className={
                    emailError
                      ? "mt-1 h-9 w-full rounded-lg border border-red-500 bg-dark-secondary/[0.05] px-3 text-sm text-dark-primary"
                      : "mt-1 h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm text-dark-primary"
                  }
                />
                {emailError ? (
                  <span className="mt-1 block text-[11px] text-red-600" role="alert">
                    {emailError}
                    {customerEmailDraft !== lead.customerEmail ? (
                      <>
                        {" "}
                        <button
                          type="button"
                          className="underline"
                          onClick={() => resetContactDraft("customerEmail")}
                        >
                          Reset to saved
                        </button>
                      </>
                    ) : null}
                  </span>
                ) : null}
              </label>
              <label className="text-xs text-mid-green">
                Phone
                <input
                  type="tel"
                  value={customerPhoneDraft}
                  onChange={(e) =>
                    onContactDraftChange("customerPhone", e.target.value)
                  }
                  onBlur={() => blurContactFieldSave("customerPhone")}
                  aria-invalid={phoneError ? true : undefined}
                  className={
                    phoneError
                      ? "mt-1 h-9 w-full rounded-lg border border-red-500 bg-dark-secondary/[0.05] px-3 text-sm text-dark-primary"
                      : "mt-1 h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm text-dark-primary"
                  }
                />
                {phoneError ? (
                  <span className="mt-1 block text-[11px] text-red-600" role="alert">
                    {phoneError}
                    {customerPhoneDraft !== lead.customerPhone ? (
                      <>
                        {" "}
                        <button
                          type="button"
                          className="underline"
                          onClick={() => resetContactDraft("customerPhone")}
                        >
                          Reset to saved
                        </button>
                      </>
                    ) : null}
                  </span>
                ) : null}
              </label>
            </div>
            {lead.party ? (
              <div className="mt-3 rounded-xl bg-dark-secondary/[0.04] p-3 text-xs">
                <p className="font-medium">
                  Linked party: {lead.party.legalName}
                  {lead.party.gstin ? ` · GSTIN ${lead.party.gstin}` : ""}
                </p>
                {lead.party.addresses[0] ? (
                  <p className="mt-1 text-mid-green">
                    {lead.party.addresses[0].addressLine1},{" "}
                    {lead.party.addresses[0].city}, {lead.party.addresses[0].state}{" "}
                    {lead.party.addresses[0].postalCode}
                  </p>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className="rounded-2xl border border-dark-primary/8 bg-white p-4">
            <LeadStageProcess
              stage={lead.leadStage as LeadStage}
              reasonDraft={stageReason}
              onReasonChange={setStageReason}
              onChangeStage={(to) => void changeStage(to)}
              disabled={saving}
            />
          </section>

          <section className="rounded-2xl border border-dark-primary/8 bg-white p-4">
            <h2 className="text-sm font-semibold">Sales information</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-mid-green">
                Owner
                {perms.canAssignLeads ? (
                  <LeadOwnerPicker
                    value={lead.assignedTo?.id || ""}
                    users={users}
                    current={lead.assignedTo}
                    ariaLabel="Owner"
                    variant="panel"
                    onChange={(userId) =>
                      void patch({ assignedToUserId: userId })
                    }
                  />
                ) : (
                  <p className="mt-1 text-sm text-dark-primary">
                    {leadOwnerLabel(lead.assignedTo)}
                  </p>
                )}
              </label>
              <label className="text-xs text-mid-green">
                Priority
                <select
                  value={lead.priority}
                  onChange={(e) => void patch({ priority: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm"
                >
                  {LEAD_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {LEAD_PRIORITY_LABELS[p]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-mid-green">
                Category
                <input
                  defaultValue={lead.category || lead.parsedCategory || ""}
                  onBlur={(e) => {
                    if (e.target.value !== (lead.category || "")) {
                      void patch({ category: e.target.value });
                    }
                  }}
                  className="mt-1 h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm"
                />
              </label>
              <label className="text-xs text-mid-green">
                Expected value
                <input
                  type="number"
                  min={0}
                  step="any"
                  defaultValue={
                    lead.expectedValue != null ? String(lead.expectedValue) : ""
                  }
                  onBlur={(e) => {
                    const parsed = parseLeadExpectedValueInput(e.target.value);
                    if (!parsed.ok) {
                      e.target.value =
                        lead.expectedValue != null
                          ? String(lead.expectedValue)
                          : "";
                      return;
                    }
                    void patch({ expectedValue: parsed.value });
                  }}
                  className="mt-1 h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm"
                />
              </label>
              <label className="text-xs text-mid-green">
                Expected closure
                <input
                  type="date"
                  defaultValue={
                    lead.expectedClosureAt
                      ? lead.expectedClosureAt.slice(0, 10)
                      : ""
                  }
                  onChange={(e) =>
                    void patch({
                      expectedClosureAt: e.target.value || null,
                    })
                  }
                  className="mt-1 h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm"
                />
              </label>
              <label className="text-xs text-mid-green sm:col-span-2">
                Requirement
                <textarea
                  key={`rq-${lead.id}-${requirementDisplayRawText.slice(0, 24)}`}
                  defaultValue={requirementDisplayRawText}
                  rows={4}
                  onBlur={(e) => {
                    if (e.target.value !== requirementDisplayRawText) {
                      void patch({ rawText: e.target.value });
                    }
                  }}
                  className="mt-1 w-full rounded-lg bg-dark-secondary/[0.05] px-3 py-2 text-sm break-words [overflow-wrap:anywhere]"
                />
              </label>
            </div>
          </section>

          <section className="rounded-2xl border border-dark-primary/8 bg-white p-4">
            <h2 className="text-sm font-semibold">Related documents</h2>
            <div className="mt-3 space-y-2">
              <div className="rounded-xl bg-dark-secondary/[0.04] p-3 text-sm">
                <p className="font-medium">Original enquiry</p>
                <p className="mt-1 min-w-0 text-xs text-mid-green break-words line-clamp-4 [overflow-wrap:anywhere]">
                  {lead.subject || lead.rawText || "—"}
                </p>
              </div>
              {lead.quotes.map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between rounded-xl border border-dark-primary/8 px-3 py-2 text-sm"
                >
                  <div>
                    <Link href={`/quotes/${q.id}`} className="font-medium hover:underline">
                      {q.quoteNumber}
                    </Link>
                    <p className="text-xs text-mid-green">
                      {q.status.replaceAll("_", " ")} · v{q.version} ·{" "}
                      {formatMoney(q.grandTotal)}
                      {q.needsAssistance ? " · needs reply" : ""}
                    </p>
                    {q.lastReplyIntent || q.lastAnalysisSummary ? (
                      <p className="mt-0.5 text-xs text-amber-900/80 line-clamp-2">
                        {q.lastReplyIntent
                          ? `${q.lastReplyIntent.replaceAll("_", " ").toLowerCase()}`
                          : ""}
                        {q.lastReplyIntent && q.lastAnalysisSummary ? " · " : ""}
                        {q.lastAnalysisSummary || ""}
                      </p>
                    ) : null}
                  </div>
                  <div className="text-xs text-mid-green">
                    {q.proformaInvoices.map((p) => (
                      <Link
                        key={p.id}
                        href={`/proformas/${p.id}`}
                        className="mr-2 hover:underline"
                      >
                        PI {p.number}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
              {lead.invoices?.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between rounded-xl border border-dark-primary/8 px-3 py-2 text-sm"
                >
                  <Link href={`/invoices/${inv.id}`} className="font-medium hover:underline">
                    Invoice {inv.number}
                  </Link>
                  <span className="text-xs text-mid-green">
                    {inv.status} · {formatMoney(inv.total)}
                  </span>
                </div>
              ))}
              {!lead.quotes.length ? (
                <p className="text-sm text-mid-green">No quotations yet.</p>
              ) : null}
            </div>
          </section>
        </div>

        <div className="min-w-0 space-y-4">
          <section className="rounded-2xl border border-dark-primary/8 bg-white p-4">
            <h2 className="text-sm font-semibold">Schedule follow-up</h2>
            <div className="mt-3 space-y-2">
              <select
                value={followType}
                onChange={(e) => setFollowType(e.target.value)}
                className="h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm"
              >
                <option value="CALL">Call</option>
                <option value="EMAIL">Email</option>
                <option value="MEETING">Meeting</option>
                <option value="TASK">Task</option>
              </select>
              <label
                htmlFor="lead-follow-up-due"
                className="block text-xs font-medium text-mid-green"
              >
                Follow-up date and time
                <input
                  id="lead-follow-up-due"
                  type="datetime-local"
                  value={followDue}
                  min={minLocalDateTimeInputValue()}
                  onChange={(e) => {
                    setFollowDue(e.target.value);
                    setFollowScheduleError("");
                  }}
                  aria-label="Follow-up date and time"
                  aria-invalid={Boolean(followDueFutureError || followScheduleError)}
                  className="mt-1 h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm font-normal text-dark-primary"
                />
              </label>
              {followDueFutureError || followScheduleError ? (
                <p className="text-xs text-red-700" role="alert">
                  {followDueFutureError || followScheduleError}
                </p>
              ) : null}
              <input
                value={followTitle}
                onChange={(e) => setFollowTitle(e.target.value)}
                placeholder="Title / notes"
                className="h-9 w-full rounded-lg bg-dark-secondary/[0.05] px-3 text-sm"
              />
              <button
                type="button"
                disabled={
                  schedulingFollowUp ||
                  !followDue ||
                  Boolean(followDueFutureError)
                }
                onClick={() => void scheduleFollowUp()}
                className="rounded-full bg-dark-primary px-3 py-1.5 text-sm text-background disabled:opacity-50"
              >
                {schedulingFollowUp ? "Scheduling…" : "Schedule"}
              </button>
            </div>
            <div className="mt-4 space-y-2">
              {activeFollowUps.map((f) => renderFollowUpRow(f))}
              {historyFollowUps.length > 0 ? (
                <>
                  <p className="border-t border-dark-primary/8 pt-3 text-[11px] font-medium uppercase tracking-wide text-mid-green/70">
                    History ({historyFollowUps.length})
                  </p>
                  {historyFollowUps.map((f) =>
                    renderFollowUpRow(f, { muted: true })
                  )}
                </>
              ) : null}
            </div>
          </section>

          <section className="rounded-2xl border border-dark-primary/8 bg-white p-4">
            <h2 className="text-sm font-semibold">Activity timeline</h2>
            <div className="mt-3 flex gap-2">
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
            <ol className="mt-4 space-y-3">
              {lead.activities.map((a) => (
                <li key={a.id} className="border-l-2 border-mid-green/30 pl-3 text-xs">
                  <p className="font-medium text-dark-primary">
                    {a.title || a.type}
                  </p>
                  {a.body ? (
                    <p className="mt-0.5 min-w-0 break-words text-mid-green [overflow-wrap:anywhere]">
                      {a.body}
                    </p>
                  ) : null}
                  <p className="mt-1 text-[11px] text-mid-green/80">
                    {formatDistanceToNowStrict(new Date(a.createdAt), {
                      addSuffix: true,
                    })}
                    {a.actor ? ` · ${a.actor.name || a.actor.email}` : ""}
                  </p>
                </li>
              ))}
              {!lead.activities.length ? (
                <p className="text-sm text-mid-green">No activity yet.</p>
              ) : null}
            </ol>
          </section>

          <section className="rounded-2xl border border-dark-primary/8 bg-white p-4">
            <h2 className="text-sm font-semibold">Stage history</h2>
            <ol className="mt-3 space-y-2 text-xs">
              {lead.stageHistory.map((h) => (
                <li key={h.id} className="flex justify-between gap-2">
                  <span>
                    {h.fromStage
                      ? LEAD_STAGE_LABELS[
                          h.fromStage as keyof typeof LEAD_STAGE_LABELS
                        ]
                      : "—"}
                    {" → "}
                    {LEAD_STAGE_LABELS[h.toStage as keyof typeof LEAD_STAGE_LABELS]}
                    {h.reason ? ` (${h.reason})` : ""}
                  </span>
                  <span className="shrink-0 text-mid-green">
                    {format(new Date(h.createdAt), "dd MMM")}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
