import { campaignNameFieldError } from "@/lib/campaigns/campaign-name";

export type NewCampaignDraftInput = {
  name: string;
  launchMode: "INSTANT" | "SCHEDULED";
  scheduledAt: string;
  recipientMode: "TELEMARKETING" | "LEADS" | "CSV";
  csvRowCount: number;
};

export type NewCampaignTouched = {
  name?: boolean;
  scheduledAt?: boolean;
  csvRecipients?: boolean;
};

export type NewCampaignFieldErrors = {
  name?: string;
  scheduledAt?: string;
  csvRecipients?: string;
};

export function formatDatetimeLocalMin(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function newCampaignFieldErrors(
  draft: NewCampaignDraftInput,
  opts: { touched: NewCampaignTouched; submitAttempted: boolean; now?: Date }
): NewCampaignFieldErrors {
  const { touched, submitAttempted, now = new Date() } = opts;
  const show = (field: keyof NewCampaignTouched) =>
    Boolean(submitAttempted || touched[field]);

  const errors: NewCampaignFieldErrors = {};

  if (show("name")) {
    const nameError = campaignNameFieldError(draft.name);
    if (nameError) errors.name = nameError;
  }

  if (draft.launchMode === "SCHEDULED") {
    const trimmed = draft.scheduledAt.trim();
    if (trimmed) {
      const parsed = new Date(trimmed);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= now.getTime()) {
        errors.scheduledAt = "Scheduled time must be in the future";
      }
    } else if (show("scheduledAt")) {
      errors.scheduledAt = "Scheduled time is required";
    }
  }

  if (
    draft.recipientMode === "CSV" &&
    draft.csvRowCount === 0 &&
    show("csvRecipients")
  ) {
    errors.csvRecipients = "Upload a CSV with recipient phone numbers";
  }

  return errors;
}

export function newCampaignCanSaveDraft(draft: NewCampaignDraftInput): boolean {
  if (campaignNameFieldError(draft.name)) return false;
  if (draft.recipientMode === "CSV" && draft.csvRowCount === 0) return false;
  return true;
}

export function newCampaignCanLaunch(draft: NewCampaignDraftInput): boolean {
  return newCampaignCanSaveDraft(draft);
}

export function newCampaignCanSchedule(
  draft: NewCampaignDraftInput,
  now: Date = new Date()
): boolean {
  if (!newCampaignCanSaveDraft(draft)) return false;
  if (draft.launchMode !== "SCHEDULED") return false;
  const trimmed = draft.scheduledAt.trim();
  if (!trimmed) return false;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= now.getTime()) {
    return false;
  }
  return true;
}