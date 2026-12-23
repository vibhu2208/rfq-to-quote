export type LeadFollowUpAction = "complete" | "reschedule" | "cancel";

export type LeadFollowUpBusyState = {
  id: string;
  action: LeadFollowUpAction;
} | null;

const IDLE_LABELS: Record<LeadFollowUpAction, string> = {
  complete: "Complete",
  reschedule: "Save time",
  cancel: "Cancel",
};

const BUSY_LABELS: Record<LeadFollowUpAction, string> = {
  complete: "Completing…",
  reschedule: "Saving…",
  cancel: "Cancelling…",
};

export function isLeadFollowUpRowBusy(
  busy: LeadFollowUpBusyState,
  followUpId: string
): boolean {
  return busy?.id === followUpId;
}

export function isLeadFollowUpActionBusy(
  busy: LeadFollowUpBusyState,
  followUpId: string,
  action: LeadFollowUpAction
): boolean {
  return busy?.id === followUpId && busy.action === action;
}

export function leadFollowUpActionButtonLabel(
  action: LeadFollowUpAction,
  busy: LeadFollowUpBusyState,
  followUpId: string
): string {
  if (busy?.id === followUpId && busy.action === action) {
    return BUSY_LABELS[action];
  }
  return IDLE_LABELS[action];
}

export function leadCreateQuoteButtonLabel(
  creatingQuote: boolean,
  variant: "page" | "drawer" = "page"
): string {
  if (creatingQuote) return "Creating…";
  return variant === "drawer" ? "Create quote" : "Create quotation";
}