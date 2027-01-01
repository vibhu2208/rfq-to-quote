"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BellPlus,
  BellRing,
  Building2,
  ChevronDown,
  Copy,
  Link2,
  Loader2,
  Mail,
  Pencil,
  Phone,
  PhoneCall,
  Plus,
  User,
  UserCircle,
  UserRoundCheck,
  X,
} from "lucide-react";
import { CallStatusDropdown } from "@/components/telemarketing/call-status-dropdown";
import { CallStatusPill, STATUS_DOT_CLASS } from "@/components/telemarketing/status-chip";
import { telHref } from "@/components/telemarketing/telemarketing-contact-row";
import {
  ModalField,
  TelemarketingModal,
  modalFieldClass,
  modalPrimaryButtonClass,
  modalSecondaryButtonClass,
} from "@/components/telemarketing/telemarketing-modal";
import { callbackBadge, endOfLocalDay } from "@/lib/telemarketing/callback-badge";
import { FOLLOW_UP_PRESETS, followUpPresetDate } from "@/lib/telemarketing/follow-up-presets";
import { TelemarketingTimelineList } from "@/components/telemarketing/timeline-ui";
import {
  DateTimePicker,
  toLocalDateTimeValue,
  parseLocalDateTimeValue,
} from "@/components/ui/date-time-picker";
import {
  LOG_CALL_STATUSES,
  REMINDER_TYPES,
  TELEMARKETING_CALL_STATUS_LABELS,
  telemarketingPatchSuccessMessage,
} from "@/lib/telemarketing/constants";
import { useToast } from "@/components/app-toast";
import { useCrmPermissions } from "@/lib/access/client";
import type { TelemarketingCallStatus } from "@prisma/client";
import { CallbackDueModal } from "@/components/telemarketing/callback-due-modal";
import { ConfirmModal } from "@/components/telemarketing/confirm-modal";
import {
  defaultLogCallStatus,
  formatTelemarketingInstant,
  validateFutureDateTime,
} from "@/lib/telemarketing/datetime";
import {
  validateEmailInput,
  validatePhoneInput,
} from "@/lib/telemarketing/validation";
import {
  dialogBackdropDismissProps,
  useDismissOnEscape,
} from "@/lib/dialog-dismiss";
import {
  buildTelemarketingDrawerRowUpdate,
  buildTelemarketingDrawerRowUpdateAfterCallLog,
  insertTelemarketingReminderSorted,
  mergeTelemarketingDrawerAfterCallLog,
  mergeTelemarketingDrawerContactAfterPatch,
  removeTelemarketingReminderById,
  type TelemarketingDrawerRowUpdate,
} from "@/lib/telemarketing/drawer-optimistic";
import { telemarketingDrawerNameFieldValidation } from "@/lib/telemarketing/drawer-field-validation";

type UserRef = { id: string; name: string; email: string };

type ContactDetail = {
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
  assignedTo: UserRef | null;
  calls: Array<{
    id: string;
    status: string;
    note: string;
    followUpAt: string | null;
    createdAt: string;
    actor: UserRef | null;
  }>;
  reminders: Array<{
    id: string;
    type: string;
    status: string;
    dueAt: string;
    notes: string;
    assignedTo: UserRef | null;
  }>;
  timeline: Array<{
    id: string;
    type: string;
    title: string;
    body: string;
    createdAt: string;
    actor: UserRef | null;
  }>;
  alternatives: Array<{
    id: string;
    name: string;
    role: string;
    phone: string;
    email: string;
    company: string;
    callStatus: TelemarketingCallStatus;
  }>;
  convertedLead: {
    id: string;
    leadNumber: string;
    leadStage: string;
    quotes: Array<{ id: string; quoteNumber: string; status: string }>;
  } | null;
};

type Tab = "calls" | "reminders" | "timeline" | "linked";

export type TelemarketingDrawerEscapeLayers = {
  editField: string | null;
  tagAdding: boolean;
  logOpen: boolean;
  reminderOpen: boolean;
  linkFormOpen: boolean;
  callbackOpen: boolean;
  leadConfirmOpen: boolean;
};

/** True when Escape should dismiss an inner layer, not the whole drawer. */
export function hasTelemarketingDrawerInnerEscapeLayer(
  layers: TelemarketingDrawerEscapeLayers
): boolean {
  return (
    layers.editField !== null ||
    layers.tagAdding ||
    layers.logOpen ||
    layers.reminderOpen ||
    layers.linkFormOpen ||
    layers.callbackOpen ||
    layers.leadConfirmOpen
  );
}

export function TelemarketingContactDrawer({
  contactId,
  users,
  onClose,
  onChanged,
  onUpdated,
}: {
  contactId: string;
  users: UserRef[];
  onClose: () => void;
  onChanged?: () => void;
  onUpdated?: (info: TelemarketingDrawerRowUpdate) => void;
}) {
  const { toast } = useToast();
  const perms = useCrmPermissions();
  const [contact, setContact] = useState<ContactDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const loadGenRef = useRef(0);
  const hasContactRef = useRef(false);
  const [tab, setTab] = useState<Tab>("timeline");
  const [logOpen, setLogOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [discardNoteConfirmOpen, setDiscardNoteConfirmOpen] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [logStatus, setLogStatus] = useState<(typeof LOG_CALL_STATUSES)[number]>("CONNECTED");
  const [logNote, setLogNote] = useState("");
  const [logFollowUp, setLogFollowUp] = useState("");
  const [reminderType, setReminderType] = useState<(typeof REMINDER_TYPES)[number]["value"]>("CALL");
  const [reminderDue, setReminderDue] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    return toLocalDateTimeValue(d);
  });
  const [reminderNotes, setReminderNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);
  const [logError, setLogError] = useState("");
  const [callbackOpen, setCallbackOpen] = useState(false);
  const [leadConfirmOpen, setLeadConfirmOpen] = useState(false);
  const [leadConfirmBusy, setLeadConfirmBusy] = useState(false);
  const [editField, setEditField] = useState<string | null>(null);
  const [fieldDraft, setFieldDraft] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [tagAdding, setTagAdding] = useState(false);
  const [linkFormOpen, setLinkFormOpen] = useState(false);
  const [linkDraft, setLinkDraft] = useState({ name: "", phone: "", email: "", role: "" });
  const [linkSaving, setLinkSaving] = useState(false);
  const [linkError, setLinkError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [fieldSaving, setFieldSaving] = useState<string | null>(null);
  const [completingReminderId, setCompletingReminderId] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());

  const logFollowUpDate = useMemo(
    () => (logFollowUp ? parseLocalDateTimeValue(logFollowUp) : null),
    [logFollowUp]
  );
  const logFollowUpInvalid = Boolean(
    logFollowUpDate && validateFutureDateTime(logFollowUpDate)
  );
  const logSubmitDisabled = !logNote.trim() || saving || logFollowUpInvalid;
  const logDisabledReason = !logNote.trim()
    ? "Add a call update before logging."
    : logFollowUpInvalid
      ? validateFutureDateTime(logFollowUpDate!) || "Follow-up must be in the future."
      : "";

  const reminderDueDate = useMemo(
    () => parseLocalDateTimeValue(reminderDue),
    [reminderDue]
  );
  const reminderInvalid = Boolean(
    reminderDueDate && validateFutureDateTime(reminderDueDate)
  );
  const reminderSubmitDisabled = !reminderNotes.trim() || saving || reminderInvalid;
  const reminderDisabledReason = !reminderNotes.trim()
    ? "Reminder notes are required."
    : reminderInvalid
      ? validateFutureDateTime(reminderDueDate!) || "Due time must be in the future."
      : "";

  const load = useCallback(async () => {
    const gen = ++loadGenRef.current;
    if (hasContactRef.current) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch(`/api/telemarketing/contacts/${contactId}`);
      const data = await res.json();
      if (gen !== loadGenRef.current) return;
      const next = data.contact || null;
      setContact(next);
      hasContactRef.current = Boolean(next);
    } finally {
      if (gen === loadGenRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [contactId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const mq = window.matchMedia("(max-height: 720px)");
    const sync = () => {
      if (mq.matches) setDetailsOpen(false);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (logOpen) {
        e.preventDefault();
        e.stopPropagation();
        setLogOpen(false);
        return;
      }
      if (reminderOpen) {
        e.preventDefault();
        e.stopPropagation();
        setReminderOpen(false);
        return;
      }
      if (linkFormOpen) {
        e.preventDefault();
        e.stopPropagation();
        setLinkFormOpen(false);
        return;
      }
      if (callbackOpen || leadConfirmOpen) return;
      if (editField) return;
      if (tagAdding) return;
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [
    logOpen,
    reminderOpen,
    callbackOpen,
    leadConfirmOpen,
    linkFormOpen,
    editField,
    tagAdding,
  ]);

  async function patch(body: Record<string, unknown>) {
    const savingId = toast.saving();
    let settled = false;
    try {
      const res = await fetch(`/api/telemarketing/contacts/${contactId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = typeof data.error === "string" ? data.error : "Update failed";
        toast.settle(savingId, msg, "error");
        settled = true;
        throw new Error(msg);
      }
      toast.settle(
        savingId,
        telemarketingPatchSuccessMessage(body, data.leadNumber),
        "success"
      );
      settled = true;
      setContact((c) =>
        c ? mergeTelemarketingDrawerContactAfterPatch(c, data) : c
      );
      const rowUpdate = buildTelemarketingDrawerRowUpdate(contactId, data);
      if (rowUpdate) onUpdated?.(rowUpdate);
      if (!data.contact && typeof data.updatedAt !== "string") {
        void load();
      }
      if (data.leadNumber) {
        void load();
      }
      void onChanged?.();
      return data;
    } catch (error) {
      if (!settled) toast.settle(savingId, "Update failed", "error");
      throw error;
    }
  }

  async function patchAssignee(userId: string | null) {
    await patch({ assignedToUserId: userId || null });
  }

  async function patchStatus(callStatus: TelemarketingCallStatus, callbackDueAt?: string) {
    const body: Record<string, unknown> = { callStatus };
    if (callbackDueAt) body.callbackDueAt = callbackDueAt;
    await patch(body);
  }

  function handleDrawerStatusPick(next: TelemarketingCallStatus) {
    if (next === "CALL_BACK_REQUESTED") {
      setCallbackOpen(true);
      return false;
    }
  }

  function moveToLead() {
    setLeadConfirmOpen(true);
  }

  async function confirmMoveToLead() {
    setLeadConfirmBusy(true);
    try {
      await patch({ moveToLead: true });
      setLeadConfirmOpen(false);
    } finally {
      setLeadConfirmBusy(false);
    }
  }

  async function saveField(field: string, value: string) {
    let patchValue = value;
    if (field === "name") {
      const v = telemarketingDrawerNameFieldValidation(value);
      if (!v.ok) {
        setFieldError(v.error);
        throw new Error(v.error);
      }
      patchValue = v.value;
    }
    if (field === "phone") {
      const v = validatePhoneInput(value);
      if (!v.ok) {
        setFieldError(v.error);
        throw new Error(v.error);
      }
      patchValue = v.value;
    }
    if (field === "email") {
      const v = validateEmailInput(value);
      if (!v.ok) {
        setFieldError(v.error);
        throw new Error(v.error);
      }
      patchValue = v.value;
    }
    setFieldError("");
    setFieldSaving(field);
    try {
      await patch({ [field]: patchValue });
      setEditField(null);
      setFieldError("");
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Update failed";
      if (field === "name" || field === "phone" || field === "email") {
        setFieldError(msg);
      }
      throw error;
    } finally {
      setFieldSaving(null);
    }
  }

  async function addTag() {
    if (!contact || !tagInput.trim()) return;
    const next = [...new Set([...contact.tags, tagInput.trim().toLowerCase()])];
    setTagInput("");
    await patch({ tags: next });
  }

  async function removeTag(tag: string) {
    if (!contact) return;
    await patch({ tags: contact.tags.filter((t) => t !== tag) });
  }

  async function addNote() {
    const body = noteDraft.trim();
    if (!body) return;
    setNoteSaving(true);
    const optimistic = {
      id: `tmp-${Date.now()}`,
      type: "NOTE",
      title: "Note",
      body,
      createdAt: new Date().toISOString(),
      actor: null,
    };
    const touchedAt = new Date().toISOString();
    setContact((c) =>
      c ? { ...c, timeline: [optimistic, ...c.timeline], updatedAt: touchedAt } : c
    );
    setNoteDraft("");
    try {
      await patch({ note: body });
    } catch {
      await load();
    } finally {
      setNoteSaving(false);
    }
  }

  async function submitLogCall() {
    if (!logNote.trim()) {
      setLogError("Call update is required");
      return;
    }
    const followUpAt = parseLocalDateTimeValue(logFollowUp);
    if (followUpAt) {
      const err = validateFutureDateTime(followUpAt);
      if (err) {
        setLogError(err);
        return;
      }
    }
    setLogError("");
    setSaving(true);
    const savingId = toast.saving();
    try {
      const res = await fetch(`/api/telemarketing/contacts/${contactId}/calls`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: logStatus,
          note: logNote.trim(),
          followUpAt: followUpAt ? followUpAt.toISOString() : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = typeof data.error === "string" ? data.error : "Could not log call";
        setLogError(msg);
        toast.settle(savingId, msg, "error");
        return;
      }
      toast.settle(savingId, "Call logged", "success");
      setLogOpen(false);
      setLogNote("");
      setLogFollowUp("");
      const loggedCall = data.call as {
        id: string;
        status: string;
        note: string;
        followUpAt?: string | null;
        createdAt: string;
      };
      setContact((c) =>
        c
          ? mergeTelemarketingDrawerAfterCallLog(c, {
              ...loggedCall,
              status: loggedCall.status,
            })
          : c
      );
      onUpdated?.(
        buildTelemarketingDrawerRowUpdateAfterCallLog(contactId, {
          status: loggedCall.status,
          createdAt: loggedCall.createdAt,
        })
      );
      if (data.lead) {
        void load();
      }
      onChanged?.();
    } catch {
      toast.settle(savingId, "Could not log call", "error");
    } finally {
      setSaving(false);
    }
  }

  function openLogCallModal() {
    if (contact) {
      setLogStatus(
        defaultLogCallStatus(contact.callStatus) as (typeof LOG_CALL_STATUSES)[number]
      );
    }
    setLogError("");
    setLogOpen(true);
  }

  async function submitReminder() {
    if (!reminderNotes.trim()) return;
    const due = parseLocalDateTimeValue(reminderDue);
    if (!due) return;
    setSaving(true);
    const savingId = toast.saving();
    try {
      const res = await fetch(`/api/telemarketing/contacts/${contactId}/reminders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: reminderType,
          dueAt: due.toISOString(),
          notes: reminderNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = typeof data.error === "string" ? data.error : "Could not add reminder";
        toast.settle(savingId, msg, "error");
        return;
      }
      const raw = data.reminder as {
        id: string;
        type: string;
        status?: string;
        dueAt: string;
        notes: string;
        assignedTo?: UserRef | null;
      };
      const created = {
        id: raw.id,
        type: raw.type,
        status: raw.status ?? "PENDING",
        dueAt: typeof raw.dueAt === "string" ? raw.dueAt : new Date(raw.dueAt).toISOString(),
        notes: raw.notes,
        assignedTo: raw.assignedTo ?? null,
      };
      setContact((c) =>
        c
          ? { ...c, reminders: insertTelemarketingReminderSorted(c.reminders, created) }
          : c
      );
      setReminderOpen(false);
      setReminderNotes("");
      toast.settle(savingId, "Reminder added", "success");
      void load();
      void onChanged?.();
    } catch {
      toast.settle(savingId, "Could not add reminder", "error");
    } finally {
      setSaving(false);
    }
  }

  async function completeReminder(id: string) {
    if (completingReminderId) return;
    setCompletingReminderId(id);
    const savingId = toast.saving();
    try {
      const res = await fetch(`/api/telemarketing/reminders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "DONE" }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = typeof data.error === "string" ? data.error : "Could not complete reminder";
        toast.settle(savingId, msg, "error");
        return;
      }
      setContact((c) =>
        c ? { ...c, reminders: removeTelemarketingReminderById(c.reminders, id) } : c
      );
      toast.settle(savingId, "Reminder completed", "success");
      void load();
      void onChanged?.();
    } catch {
      toast.settle(savingId, "Could not complete reminder", "error");
    } finally {
      setCompletingReminderId(null);
    }
  }

  async function submitLinkedContact() {
    setLinkError("");
    if (!linkDraft.phone.trim() && !linkDraft.email.trim()) {
      setLinkError("Phone or email is required");
      return;
    }
    setLinkSaving(true);
    const savingId = toast.saving();
    try {
      const res = await fetch(`/api/telemarketing/contacts/${contactId}/alternatives`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(linkDraft),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = typeof data.error === "string" ? data.error : "Could not link contact";
        setLinkError(msg);
        toast.settle(savingId, msg, "error");
        return;
      }
      setLinkDraft({ name: "", phone: "", email: "", role: "" });
      setLinkFormOpen(false);
      toast.settle(savingId, "Linked contact added", "success");
      await load();
      onChanged?.();
    } catch {
      toast.settle(savingId, "Could not link contact", "error");
    } finally {
      setLinkSaving(false);
    }
  }

  async function copyContactDetails() {
    if (!contact) return;
    const lines = [
      contact.name?.trim() || "",
      contact.company?.trim() || "",
      contact.role?.trim() || "",
      contact.phone?.trim() || "",
      contact.email?.trim() || "",
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast("Contact details copied", "success");
    } catch {
      toast("Could not copy", "error");
    }
  }

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "calls", label: "Calls", count: contact?.calls.length },
    {
      id: "reminders",
      label: "Reminders",
      count: contact?.reminders.filter((r) => r.status === "PENDING").length,
    },
    { id: "timeline", label: "Timeline" },
    { id: "linked", label: "Linked", count: contact?.alternatives.length },
  ];

  const title =
    contact?.name?.trim() || contact?.company?.trim() || (loading ? "Loading…" : "Contact");
  const subtitle = contact
    ? [contact.name?.trim() ? contact.company?.trim() : "", contact.role?.trim()]
        .filter(Boolean)
        .join(" · ")
    : "";

  const dueBadge = contact
    ? callbackBadge(contact.reminders, nowMs, endOfLocalDay(new Date(nowMs)).getTime())
    : null;
  const dueReminder = dueBadge
    ? contact?.reminders.find((r) => r.dueAt === dueBadge.dueAt && r.status === "PENDING")
    : undefined;

  function requestClose() {
    if (noteDraft.trim() && !noteSaving) {
      setDiscardNoteConfirmOpen(true);
      return;
    }
    onClose();
  }

  const dismissBlocked = saving || noteSaving || leadConfirmBusy || linkSaving;
  const hasActiveInnerEscapeLayer = hasTelemarketingDrawerInnerEscapeLayer({
    editField,
    tagAdding,
    logOpen,
    reminderOpen,
    linkFormOpen,
    callbackOpen,
    leadConfirmOpen,
  });
  const dismiss = dismissBlocked ? () => {} : requestClose;
  useDismissOnEscape(
    !dismissBlocked && !hasActiveInnerEscapeLayer && !discardNoteConfirmOpen,
    requestClose
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-dark-primary/40"
        aria-label="Close drawer"
        disabled={dismissBlocked}
        {...dialogBackdropDismissProps(dismiss)}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="telemarketing-contact-title"
        className="relative flex h-dvh min-h-0 w-full max-w-[40rem] flex-col border-l border-dark-primary/10 bg-white shadow-[-16px_0_48px_rgba(11,43,38,0.2)] sm:max-w-[44rem]"
      >
        {/* Header */}
        <div className="shrink-0 border-b border-dark-primary/8 px-4 pb-3 pt-3 sm:px-5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-dark-secondary text-[15px] font-semibold text-background">
              {contact ? initials(title) : null}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2
                  id="telemarketing-contact-title"
                  className="truncate text-[17px] font-semibold tracking-tight text-dark-primary"
                >
                  {title}
                </h2>
                {refreshing ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-mid-green" aria-label="Refreshing" />
                ) : null}
              </div>
              {subtitle ? (
                <p className="truncate text-[13px] text-dark-primary/70">{subtitle}</p>
              ) : null}
              <p className="mt-0.5 text-[11px] text-mid-green">
                Added {contact ? formatTelemarketingInstant(contact.createdAt) : "…"}
                {contact ? (
                  <>
                    {" · Updated "}
                    {formatTelemarketingInstant(contact.updatedAt, { withTime: true })}
                  </>
                ) : null}
              </p>
            </div>
            <button
              type="button"
              onClick={dismiss}
              disabled={dismissBlocked}
              className="rounded-lg p-1.5 text-mid-green hover:bg-dark-secondary/8 hover:text-dark-primary"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {contact ? (
            <div className="mt-3 grid grid-cols-4 gap-2 text-[12px]">
              {contact.phone?.trim() ? (
                <a
                  href={telHref(contact.phone)}
                  className={`${quickActionClass} bg-dark-secondary text-background hover:bg-dark-primary`}
                >
                  <Phone className="h-4 w-4" />
                  Call
                </a>
              ) : (
                <span
                  className={`${quickActionClass} cursor-not-allowed border border-dark-primary/10 text-dark-primary/35`}
                  title="Add a phone number to call"
                  aria-disabled="true"
                >
                  <Phone className="h-4 w-4" />
                  Call
                </span>
              )}
              <button type="button" onClick={openLogCallModal} className={`${quickActionClass} ${quickActionOutline}`}>
                <PhoneCall className="h-4 w-4 text-mid-green" />
                Log call
              </button>
              <button type="button" onClick={() => setReminderOpen(true)} className={`${quickActionClass} ${quickActionOutline}`}>
                <BellPlus className="h-4 w-4 text-mid-green" />
                Reminder
              </button>
              <button
                type="button"
                onClick={moveToLead}
                disabled={Boolean(contact.convertedLead)}
                title={contact.convertedLead ? `Already lead ${contact.convertedLead.leadNumber}` : undefined}
                className={`${quickActionClass} ${quickActionOutline} disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <UserRoundCheck className="h-4 w-4 text-mid-green" />
                {contact.convertedLead ? "Lead" : "To lead"}
              </button>
            </div>
          ) : null}
        </div>

        {loading && !contact ? (
          <div className="px-5 py-10 text-sm text-mid-green">Loading…</div>
        ) : !contact ? (
          <div className="px-5 py-10 text-sm text-mid-green">Contact not found.</div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            {dueBadge && dueReminder ? (
              <div
                className={`mx-4 mt-3 flex items-start gap-2.5 rounded-xl border px-3 py-2.5 sm:mx-5 ${
                  dueBadge.kind === "overdue"
                    ? "border-rose-200 bg-rose-50"
                    : "border-amber-200 bg-amber-50"
                }`}
                role="status"
              >
                <BellRing
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    dueBadge.kind === "overdue" ? "text-rose-700" : "text-amber-700"
                  }`}
                />
                <div className="min-w-0 flex-1 text-[12px]">
                  <p className="font-semibold text-dark-primary">
                    {dueBadge.kind === "overdue" ? "Overdue" : "Due today"} ·{" "}
                    {reminderTypeLabel(dueReminder.type)}{" "}
                    <span className="font-normal text-dark-primary/70">
                      {formatTelemarketingInstant(dueReminder.dueAt, { withTime: true })}
                    </span>
                  </p>
                  {dueReminder.notes ? (
                    <p className="mt-0.5 line-clamp-2 break-words text-dark-primary/70">{dueReminder.notes}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  disabled={completingReminderId === dueReminder.id}
                  onClick={() => void completeReminder(dueReminder.id)}
                  className="shrink-0 rounded-md border border-dark-primary/15 bg-white px-2.5 py-1 font-medium text-dark-primary hover:bg-background disabled:opacity-50"
                >
                  <span className="text-[12px]">
                    {completingReminderId === dueReminder.id ? "Saving…" : "Done"}
                  </span>
                </button>
              </div>
            ) : null}

            {/* Details */}
            <div className="mx-4 mt-3 overflow-hidden rounded-xl border border-dark-primary/8 bg-background/60 sm:mx-5">
              <div className="grid grid-cols-2 gap-y-3 px-3 py-2.5 sm:grid-cols-4 sm:divide-x sm:divide-dark-primary/8">
                <MetaCell label="Status">
                  <CallStatusDropdown
                    status={contact.callStatus}
                    fullLabel
                    onBeforeChange={handleDrawerStatusPick}
                    onChange={patchStatus}
                    onMoveToLead={moveToLead}
                  />
                </MetaCell>
                <MetaCell label="Assigned to">
                  {perms.canAssignTelemarketing ? (
                  <div className="relative">
                    <select
                      className="w-full appearance-none bg-transparent pr-5 text-sm font-semibold text-dark-primary outline-none"
                      value={contact.assignedTo?.id || ""}
                      aria-label="Assigned to"
                      onChange={(e) => patchAssignee(e.target.value || null)}
                    >
                      <option value="">Unassigned</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name || u.email}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mid-green" />
                  </div>
                  ) : (
                    <span className="text-sm font-semibold text-dark-primary">
                      {contact.assignedTo?.name || contact.assignedTo?.email || "Unassigned"}
                    </span>
                  )}
                </MetaCell>
                <MetaCell label="Source">
                  <span className="font-semibold capitalize text-dark-primary">
                    {contact.source.toLowerCase()}
                  </span>
                </MetaCell>
                <MetaCell label="Tags">
                  <div className="space-y-1.5 text-[10px]">
                    <div className="flex flex-wrap items-center gap-1">
                      {contact.tags.map((t) => (
                        <button
                          key={t}
                          type="button"
                          className="rounded-md bg-light-green/30 px-1.5 py-0.5 font-medium text-dark-secondary hover:bg-rose-100 hover:text-rose-800"
                          onClick={() => removeTag(t)}
                          title="Remove tag"
                        >
                          {t} ×
                        </button>
                      ))}
                      {!tagAdding ? (
                        <button
                          type="button"
                          onClick={() => setTagAdding(true)}
                          className="inline-flex items-center gap-0.5 rounded-md border border-dashed border-mid-green/40 px-1.5 py-0.5 font-semibold text-mid-green hover:bg-light-green/20"
                        >
                          <Plus className="h-3 w-3" /> Add
                        </button>
                      ) : null}
                    </div>
                    {tagAdding ? (
                      <div className="flex gap-1">
                        <input
                          autoFocus
                          className="min-w-0 flex-1 rounded-md border border-dark-primary/10 bg-white px-1.5 py-0.5 text-[11px] outline-none focus:border-mid-green/40"
                          placeholder="Tag"
                          value={tagInput}
                          onChange={(e) => setTagInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void addTag().then(() => setTagAdding(false));
                            }
                            if (e.key === "Escape") {
                              e.preventDefault();
                              e.stopPropagation();
                              setTagAdding(false);
                              setTagInput("");
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => void addTag().then(() => setTagAdding(false))}
                          className="rounded-md bg-dark-secondary px-2 font-medium text-background"
                        >
                          Save
                        </button>
                      </div>
                    ) : null}
                  </div>
                </MetaCell>
              </div>

              <div className="flex items-center gap-2 border-t border-dark-primary/6 px-3 py-1.5">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  aria-expanded={detailsOpen}
                  onClick={() => setDetailsOpen((v) => !v)}
                >
                  <ChevronDown
                    className={`h-4 w-4 text-mid-green transition ${detailsOpen ? "" : "-rotate-90"}`}
                  />
                  <span className="text-[12px] font-semibold text-dark-primary">Contact details</span>
                </button>
                <button
                  type="button"
                  onClick={() => void copyContactDetails()}
                  className="rounded-md p-1.5 text-mid-green hover:bg-dark-secondary/8 hover:text-dark-primary"
                  aria-label="Copy contact details"
                  title="Copy"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
              {detailsOpen ? (
                <div className="grid gap-0 border-t border-dark-primary/6 bg-white px-2 py-1.5 sm:grid-cols-3 sm:divide-x sm:divide-dark-primary/8">
                  <CompactDetail
                    editLabel="name"
                    icon={<User className="h-3.5 w-3.5" />}
                    value={contact.name}
                    placeholder="No name"
                    editing={editField === "name"}
                    draft={fieldDraft}
                    onStart={() => {
                      setEditField("name");
                      setFieldDraft(contact.name);
                      setFieldError("");
                    }}
                    onDraft={setFieldDraft}
                    error={editField === "name" ? fieldError : ""}
                    saving={fieldSaving === "name"}
                    onSave={() => void saveField("name", fieldDraft).catch(() => undefined)}
                    onDraftChangeClearError={() => setFieldError("")}
                    onCancel={() => {
                      setEditField(null);
                      setFieldError("");
                    }}
                  />
                  <CompactDetail
                    editLabel="company"
                    icon={<Building2 className="h-3.5 w-3.5" />}
                    value={contact.company}
                    placeholder="No company"
                    editing={editField === "company"}
                    draft={fieldDraft}
                    onStart={() => {
                      setEditField("company");
                      setFieldDraft(contact.company);
                    }}
                    onDraft={setFieldDraft}
                    saving={fieldSaving === "company"}
                    onSave={() => void saveField("company", fieldDraft)}
                    onCancel={() => setEditField(null)}
                  />
                  <CompactDetail
                    editLabel="role"
                    icon={<UserCircle className="h-3.5 w-3.5" />}
                    value={contact.role}
                    placeholder="No board / role"
                    editing={editField === "role"}
                    draft={fieldDraft}
                    onStart={() => {
                      setEditField("role");
                      setFieldDraft(contact.role);
                    }}
                    onDraft={setFieldDraft}
                    saving={fieldSaving === "role"}
                    onSave={() => void saveField("role", fieldDraft)}
                    onCancel={() => setEditField(null)}
                  />
                  <CompactDetail
                    editLabel="phone"
                    icon={<Phone className="h-3.5 w-3.5" />}
                    value={contact.phone}
                    placeholder="No phone"
                    editing={editField === "phone"}
                    draft={fieldDraft}
                    onStart={() => {
                      setEditField("phone");
                      setFieldDraft(contact.phone);
                      setFieldError("");
                    }}
                    onDraft={setFieldDraft}
                    onDraftChangeClearError={() => setFieldError("")}
                    error={editField === "phone" ? fieldError : ""}
                    saving={fieldSaving === "phone"}
                    onSave={() => void saveField("phone", fieldDraft).catch(() => undefined)}
                    onCancel={() => {
                      setEditField(null);
                      setFieldError("");
                    }}
                  />
                  <CompactDetail
                    editLabel="email"
                    icon={<Mail className="h-3.5 w-3.5" />}
                    value={contact.email}
                    placeholder="No email"
                    editing={editField === "email"}
                    draft={fieldDraft}
                    onStart={() => {
                      setEditField("email");
                      setFieldDraft(contact.email);
                      setFieldError("");
                    }}
                    onDraft={setFieldDraft}
                    onDraftChangeClearError={() => setFieldError("")}
                    error={editField === "email" ? fieldError : ""}
                    saving={fieldSaving === "email"}
                    onSave={() => void saveField("email", fieldDraft).catch(() => undefined)}
                    onCancel={() => {
                      setEditField(null);
                      setFieldError("");
                    }}
                  />
                </div>
              ) : null}
            </div>

            {/* Tabs */}
            <div className="mt-2 flex shrink-0 gap-1 border-b border-dark-primary/8 px-3 text-sm" role="tablist">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={`relative inline-flex flex-1 items-center justify-center gap-1.5 px-2 py-2.5 transition ${
                    tab === t.id
                      ? "font-semibold text-dark-primary"
                      : "text-mid-green hover:text-dark-primary"
                  }`}
                >
                  {t.label}
                  {t.count ? (
                    <span
                      className={`inline-flex min-w-[1.25rem] items-center justify-center rounded-full px-1.5 text-[10px] font-semibold tabular-nums ${
                        tab === t.id ? "bg-dark-secondary text-background" : "bg-dark-primary/8 text-dark-primary/70"
                      }`}
                    >
                      {t.count}
                    </span>
                  ) : null}
                  {tab === t.id ? (
                    <span className="absolute inset-x-3 bottom-0 h-[3px] rounded-full bg-dark-secondary" />
                  ) : null}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
              {tab === "calls" ? (
                <div className="space-y-3 rounded-xl bg-background p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-dark-primary">
                      {contact.calls.length} call{contact.calls.length === 1 ? "" : "s"}
                    </p>
                    <button
                      type="button"
                      onClick={openLogCallModal}
                      className="inline-flex items-center gap-1 rounded-md bg-dark-secondary px-3 py-1.5 text-xs font-medium text-background hover:bg-dark-primary"
                    >
                      <Phone className="h-3.5 w-3.5" /> Log call
                    </button>
                  </div>
                  {contact.calls.length === 0 ? (
                    <EmptyBlock
                      title="No calls logged yet"
                      hint="Log a call to track outcomes and follow-ups."
                    />
                  ) : (
                    <div className="overflow-hidden rounded-lg border border-dark-primary/10 bg-white">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-white text-[10px] uppercase text-mid-green">
                          <tr>
                            <th className="px-3 py-2">Update</th>
                            <th className="px-3 py-2">Logged</th>
                            <th className="px-3 py-2">Follow-up</th>
                          </tr>
                        </thead>
                        <tbody>
                          {contact.calls.map((c) => (
                            <tr key={c.id} className="border-t border-dark-primary/6">
                              <td className="px-3 py-2">
                                <CallStatusPill
                                  status={c.status as ContactDetail["callStatus"]}
                                  compact
                                />
                                <p className="mt-1 break-words text-xs text-mid-green">{c.note}</p>
                              </td>
                              <td className="px-3 py-2 text-xs text-mid-green">
                                {formatTelemarketingInstant(c.createdAt, { withTime: true })}
                              </td>
                              <td className="px-3 py-2 text-xs text-mid-green">
                                {c.followUpAt
                                  ? formatTelemarketingInstant(c.followUpAt, { withTime: true })
                                  : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : null}

              {tab === "reminders" ? (
                <div className="space-y-3 rounded-xl bg-background p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-dark-primary">
                      {contact.reminders.length} reminder
                      {contact.reminders.length === 1 ? "" : "s"}
                    </p>
                    <button
                      type="button"
                      onClick={() => setReminderOpen(true)}
                      className="inline-flex items-center gap-1 rounded-md bg-dark-secondary px-3 py-1.5 text-xs font-medium text-background hover:bg-dark-primary"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add reminder
                    </button>
                  </div>
                  {contact.reminders.length === 0 ? (
                    <EmptyBlock
                      title="No reminders added yet"
                      hint="Reminders will appear here once they are added."
                    />
                  ) : (
                    <ul className="space-y-2">
                      {contact.reminders.map((r) => {
                        const overdue =
                          r.status === "PENDING" && new Date(r.dueAt).getTime() < nowMs;
                        return (
                        <li
                          key={r.id}
                          className={`rounded-lg border bg-white p-3 text-sm ${
                            overdue ? "border-rose-200 bg-rose-50/40" : "border-dark-primary/8"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-medium text-dark-primary">{r.type}</p>
                                {overdue ? (
                                  <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-rose-800">
                                    Overdue
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-xs text-mid-green">
                                Due {formatTelemarketingInstant(r.dueAt, { withTime: true })}
                              </p>
                              <p className="mt-1 break-words text-mid-green">{r.notes}</p>
                            </div>
                            {r.status === "PENDING" ? (
                              <button
                                type="button"
                                disabled={completingReminderId === r.id}
                                onClick={() => void completeReminder(r.id)}
                                className="text-xs text-mid-green underline disabled:opacity-50"
                              >
                                {completingReminderId === r.id ? "Saving…" : "Done"}
                              </button>
                            ) : (
                              <span className="text-xs text-mid-green">{r.status}</span>
                            )}
                          </div>
                        </li>
                      );
                      })}
                    </ul>
                  )}
                </div>
              ) : null}

              {tab === "timeline" ? (
                <div className="space-y-3 rounded-xl bg-background p-4">
                  <div className="rounded-lg border border-dark-primary/10 bg-white p-3">
                    <label className="text-[11px] font-medium text-mid-green">Add note</label>
                    <textarea
                      className="mt-1 w-full rounded-md border border-dark-primary/10 px-2 py-1.5 text-sm"
                      rows={2}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Write an internal note…"
                    />
                    <button
                      type="button"
                      disabled={!noteDraft.trim() || noteSaving}
                      onClick={() => void addNote()}
                      className="mt-2 rounded-md bg-dark-secondary px-3 py-1 text-xs text-background disabled:opacity-50"
                    >
                      {noteSaving ? "Saving…" : "Save note"}
                    </button>
                  </div>
                  <TelemarketingTimelineList events={contact.timeline} />
                </div>
              ) : null}

              {tab === "linked" ? (
                <div className="space-y-3 rounded-xl bg-background p-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-dark-primary">Linked contacts</p>
                    <button
                      type="button"
                      onClick={() => {
                        setLinkFormOpen(true);
                        setLinkError("");
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-dark-secondary px-3 py-1.5 text-xs font-medium text-background hover:bg-dark-primary"
                    >
                      <Plus className="h-3.5 w-3.5" /> Link new contact
                    </button>
                  </div>

                  {linkFormOpen ? (
                    <div className="space-y-2 rounded-lg border border-dark-primary/10 bg-white p-3">
                      <p className="text-xs font-semibold text-dark-primary">New linked contact</p>
                      {linkError ? <p className="text-xs text-rose-600">{linkError}</p> : null}
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          className="rounded-md border border-dark-primary/10 px-2 py-1.5 text-xs outline-none focus:border-mid-green/40"
                          placeholder="Name"
                          value={linkDraft.name}
                          onChange={(e) => setLinkDraft((d) => ({ ...d, name: e.target.value }))}
                        />
                        <input
                          className="rounded-md border border-dark-primary/10 px-2 py-1.5 text-xs outline-none focus:border-mid-green/40"
                          placeholder="Role"
                          value={linkDraft.role}
                          onChange={(e) => setLinkDraft((d) => ({ ...d, role: e.target.value }))}
                        />
                        <input
                          className="rounded-md border border-dark-primary/10 px-2 py-1.5 text-xs outline-none focus:border-mid-green/40"
                          placeholder="Phone *"
                          value={linkDraft.phone}
                          onChange={(e) => setLinkDraft((d) => ({ ...d, phone: e.target.value }))}
                        />
                        <input
                          className="rounded-md border border-dark-primary/10 px-2 py-1.5 text-xs outline-none focus:border-mid-green/40"
                          placeholder="Email *"
                          value={linkDraft.email}
                          onChange={(e) => setLinkDraft((d) => ({ ...d, email: e.target.value }))}
                        />
                      </div>
                      <p className="text-[10px] text-mid-green">Phone or email is required.</p>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className="rounded-md px-3 py-1.5 text-xs text-mid-green hover:bg-dark-secondary/8"
                          onClick={() => {
                            setLinkFormOpen(false);
                            setLinkError("");
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={linkSaving}
                          onClick={() => void submitLinkedContact()}
                          className="rounded-md bg-dark-secondary px-3 py-1.5 text-xs font-medium text-background disabled:opacity-50"
                        >
                          {linkSaving ? "Saving…" : "Save linked contact"}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {contact.convertedLead ? (
                    <div className="rounded-lg border border-dark-primary/10 bg-white p-3">
                      <p className="text-xs font-semibold uppercase text-mid-green">Lead</p>
                      <Link
                        href={`/leads/${contact.convertedLead.id}`}
                        className="text-mid-green underline"
                      >
                        {contact.convertedLead.leadNumber}
                      </Link>
                    </div>
                  ) : null}

                  {contact.alternatives.length === 0 && !contact.convertedLead && !linkFormOpen ? (
                    <div className="flex flex-col items-center py-10 text-center">
                      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-light-green/30 text-mid-green">
                        <Link2 className="h-5 w-5" />
                      </div>
                      <p className="text-sm font-semibold text-dark-primary">No linked contacts</p>
                      <p className="mt-1 text-xs text-mid-green">
                        No alternative contacts have been added.
                      </p>
                      <button
                        type="button"
                        onClick={() => setLinkFormOpen(true)}
                        className="mt-4 inline-flex items-center gap-1 rounded-md border border-dark-primary/15 bg-white px-3 py-2 text-xs font-medium text-dark-primary hover:bg-light-green/20"
                      >
                        <Plus className="h-3.5 w-3.5" /> Link new contact
                      </button>
                    </div>
                  ) : null}

                  {contact.alternatives.length > 0 ? (
                    <div className="overflow-hidden rounded-lg border border-dark-primary/10 bg-white">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#f7f8f7] text-[10px] font-semibold uppercase tracking-wide text-mid-green">
                          <tr>
                            <th className="px-3 py-2">Name</th>
                            <th className="px-3 py-2">Phone</th>
                            <th className="px-3 py-2">Email</th>
                          </tr>
                        </thead>
                        <tbody>
                          {contact.alternatives.map((a) => (
                            <tr key={a.id} className="border-t border-dark-primary/6">
                              <td className="px-3 py-2">
                                <p className="font-medium text-dark-primary">{a.name || "—"}</p>
                                {a.role?.trim() ? (
                                  <p className="text-[10px] uppercase tracking-wide text-mid-green">{a.role}</p>
                                ) : null}
                              </td>
                              <td className="px-3 py-2">
                                {a.phone ? (
                                  <a
                                    href={telHref(a.phone)}
                                    className="inline-flex items-center gap-1 font-mono text-dark-secondary hover:underline"
                                    aria-label={`Call ${a.name || a.phone}`}
                                  >
                                    <Phone className="h-3 w-3" />
                                    {a.phone}
                                  </a>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td className="px-3 py-2">
                                {a.email ? (
                                  <a href={`mailto:${a.email}`} className="text-dark-secondary hover:underline">
                                    {a.email}
                                  </a>
                                ) : (
                                  "—"
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

          </div>
        )}

        {logOpen ? (
          <TelemarketingModal
            variant="inset"
            title="Log a call"
            description={`Outcome for ${contact?.name?.trim() || contact?.company?.trim() || "contact"}`}
            onClose={() => setLogOpen(false)}
            dismissDisabled={saving}
            footer={
              <>
                <button type="button" onClick={() => setLogOpen(false)} disabled={saving} className={modalSecondaryButtonClass}>
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={logSubmitDisabled}
                  onClick={() => void submitLogCall()}
                  className={modalPrimaryButtonClass}
                >
                  {saving ? "Logging…" : "Log call"}
                </button>
              </>
            }
            footerNote={
              logError ? (
                <span className="text-rose-600">{logError}</span>
              ) : (
                logDisabledReason || null
              )
            }
          >
            <div className="space-y-4">
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-mid-green">Outcome</p>
                <div role="radiogroup" aria-label="Call outcome" className="flex flex-wrap gap-1.5 text-[12px]">
                  {LOG_CALL_STATUSES.map((s) => {
                    const selected = logStatus === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setLogStatus(s as (typeof LOG_CALL_STATUSES)[number])}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-medium transition ${
                          selected
                            ? "border-dark-secondary bg-dark-secondary text-background"
                            : "border-dark-primary/10 bg-white text-dark-primary hover:border-mid-green/40"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${STATUS_DOT_CLASS[s]} ${selected ? "ring-2 ring-background/80" : ""}`}
                          aria-hidden
                        />
                        {TELEMARKETING_CALL_STATUS_LABELS[s]}
                      </button>
                    );
                  })}
                </div>
              </div>
              <ModalField label="What happened? *">
                <textarea
                  className={`${modalFieldClass} h-auto py-2`}
                  rows={3}
                  value={logNote}
                  placeholder="e.g. Spoke to purchase head, wants a quote for 200 units"
                  onChange={(e) => setLogNote(e.target.value)}
                />
              </ModalField>
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-mid-green">Next follow-up</p>
                <div className="mb-2 flex flex-wrap gap-1.5 text-[12px]">
                  {FOLLOW_UP_PRESETS.map((p) => {
                    const value = toLocalDateTimeValue(followUpPresetDate(p.id, new Date()));
                    const selected = logFollowUp === value;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setLogFollowUp(selected ? "" : value)}
                        aria-pressed={selected}
                        className={`rounded-full border px-3 py-1 font-medium ${
                          selected
                            ? "border-mid-green bg-light-green/30 text-dark-secondary"
                            : "border-dark-primary/10 bg-white text-dark-primary hover:border-mid-green/40"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                  {logFollowUp ? (
                    <button
                      type="button"
                      onClick={() => setLogFollowUp("")}
                      className="px-1 text-mid-green hover:underline"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
                <DateTimePicker value={logFollowUp} onChange={setLogFollowUp} />
              </div>
            </div>
          </TelemarketingModal>
        ) : null}

        {callbackOpen ? (
          <CallbackDueModal
            open
            contactLabel={contact?.name || contact?.company || "Contact"}
            onClose={() => setCallbackOpen(false)}
            onConfirm={async (dueAtIso) => {
              await patchStatus("CALL_BACK_REQUESTED", dueAtIso);
              setCallbackOpen(false);
            }}
          />
        ) : null}

        <ConfirmModal
          open={leadConfirmOpen}
          title="Move to lead?"
          description={`Create a lead from ${contact?.name?.trim() || contact?.company?.trim() || "this contact"}? This moves them into Leads.`}
          confirmLabel="Move to lead"
          busy={leadConfirmBusy}
          onClose={() => {
            if (!leadConfirmBusy) setLeadConfirmOpen(false);
          }}
          onConfirm={confirmMoveToLead}
        />

        <ConfirmModal
          open={discardNoteConfirmOpen}
          title="Discard unsaved note?"
          description="You typed a note that was not saved. Close anyway?"
          confirmLabel="Discard"
          onClose={() => setDiscardNoteConfirmOpen(false)}
          onConfirm={() => {
            setDiscardNoteConfirmOpen(false);
            setNoteDraft("");
            onClose();
          }}
        />

        {reminderOpen ? (
          <TelemarketingModal
            variant="inset"
            title="Add reminder"
            description={`For ${contact?.name?.trim() || contact?.company?.trim() || "contact"}`}
            onClose={() => setReminderOpen(false)}
            dismissDisabled={saving}
            footer={
              <>
                <button type="button" onClick={() => setReminderOpen(false)} disabled={saving} className={modalSecondaryButtonClass}>
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={reminderSubmitDisabled}
                  onClick={() => void submitReminder()}
                  className={modalPrimaryButtonClass}
                >
                  {saving ? "Saving…" : "Create reminder"}
                </button>
              </>
            }
            footerNote={reminderDisabledReason || null}
          >
            <div className="space-y-4">
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-mid-green">Type</p>
                <div role="radiogroup" aria-label="Reminder type" className="flex flex-wrap gap-1.5 text-[12px]">
                  {REMINDER_TYPES.map((t) => {
                    const selected = reminderType === t.value;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setReminderType(t.value)}
                        className={`rounded-full border px-3 py-1.5 font-medium ${
                          selected
                            ? "border-dark-secondary bg-dark-secondary text-background"
                            : "border-dark-primary/10 bg-white text-dark-primary hover:border-mid-green/40"
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-mid-green">Due *</p>
                <div className="mb-2 flex flex-wrap gap-1.5 text-[12px]">
                  {FOLLOW_UP_PRESETS.map((p) => {
                    const value = toLocalDateTimeValue(followUpPresetDate(p.id, new Date()));
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setReminderDue(value)}
                        aria-pressed={reminderDue === value}
                        className={`rounded-full border px-3 py-1 font-medium ${
                          reminderDue === value
                            ? "border-mid-green bg-light-green/30 text-dark-secondary"
                            : "border-dark-primary/10 bg-white text-dark-primary hover:border-mid-green/40"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
                <DateTimePicker value={reminderDue} onChange={setReminderDue} />
              </div>
              <ModalField label="Note *">
                <textarea
                  className={`${modalFieldClass} h-auto py-2`}
                  rows={3}
                  value={reminderNotes}
                  placeholder="What should happen on this follow-up?"
                  onChange={(e) => setReminderNotes(e.target.value)}
                />
              </ModalField>
            </div>
          </TelemarketingModal>
        ) : null}
      </aside>
    </div>
  );
}


function MetaCell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 px-2 sm:px-3 first:pl-0 last:pr-0">
      <p className="text-[10px] font-medium text-mid-green">{label}</p>
      <div className="mt-1 text-sm text-dark-primary">{children}</div>
    </div>
  );
}

function CompactDetail({
  icon,
  value,
  placeholder,
  editLabel,
  editing,
  draft,
  error,
  saving,
  onStart,
  onDraft,
  onSave,
  onCancel,
  onDraftChangeClearError,
}: {
  icon: React.ReactNode;
  value: string;
  placeholder: string;
  editLabel: string;
  editing: boolean;
  draft: string;
  error?: string;
  saving?: boolean;
  onStart: () => void;
  onDraft: (v: string) => void;
  onSave: () => void;
  onCancel: () => void;
  onDraftChangeClearError?: () => void;
}) {
  const cancelingRef = useRef(false);
  useEffect(() => {
    if (editing) cancelingRef.current = false;
  }, [editing]);
  const shown = value.trim() || placeholder;
  const editAria = value.trim()
    ? `Edit ${editLabel}: ${value.trim()}`
    : `Edit ${editLabel}`;
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-2 py-2">
      <div className="flex min-w-0 items-center gap-2">
      <span className="shrink-0 text-mid-green">{icon}</span>
      {editing ? (
        <input
          autoFocus
          disabled={saving}
          aria-invalid={error ? true : undefined}
          className={`min-w-0 flex-1 rounded border bg-white px-1.5 py-0.5 text-xs outline-none disabled:opacity-60 ${
            error ? "border-rose-500 ring-1 ring-rose-500/30" : "border-mid-green/30"
          }`}
          value={draft}
          onChange={(e) => {
            onDraft(e.target.value);
            onDraftChangeClearError?.();
          }}
          onKeyDown={(e) => {
            if (saving) return;
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              cancelingRef.current = true;
              onCancel();
            }
            if (e.key === "Enter") {
              e.preventDefault();
              onSave();
            }
          }}
          onBlur={() => {
            if (saving) return;
            if (cancelingRef.current) {
              cancelingRef.current = false;
              return;
            }
            onSave();
          }}
        />
      ) : (
        <button
          type="button"
          aria-label={editAria}
          className={`flex min-w-0 flex-1 items-center gap-1 text-left text-xs ${value.trim() ? "font-medium text-dark-primary" : "text-mid-green/70"}`}
          onClick={onStart}
        >
          <span className="min-w-0 break-words leading-snug">{shown}</span>
          <Pencil className="h-3 w-3 shrink-0 opacity-40" aria-hidden />
        </button>
      )}
      </div>
      {error ? <p className="pl-6 text-[10px] text-rose-600">{error}</p> : null}
    </div>
  );
}

function EmptyBlock({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="py-8 text-center">
      <p className="text-sm font-semibold text-dark-primary">{title}</p>
      <p className="mt-1 text-xs text-mid-green">{hint}</p>
    </div>
  );
}

const quickActionClass =
  "inline-flex h-9 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 font-medium transition [&_svg]:shrink-0";
const quickActionOutline =
  "border border-dark-primary/12 bg-white text-dark-primary hover:bg-background";

function initials(label: string) {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

function reminderTypeLabel(type: string) {
  return REMINDER_TYPES.find((t) => t.value === type)?.label ?? type;
}
