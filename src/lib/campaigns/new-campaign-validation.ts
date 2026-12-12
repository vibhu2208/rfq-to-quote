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

export function newCampaignFieldErrors(
  draft: NewCampaignDraftInput,
  opts: { touched: NewCampaignTouched; submitAttempted: boolean }
): NewCampaignFieldErrors {
  const { touched, submitAttempted } = opts;
  const show = (field: keyof NewCampaignTouched) =>
    Boolean(submitAttempted || touched[field]);

  const errors: NewCampaignFieldErrors = {};

  if (show("name") && !draft.name.trim()) {
    errors.name = "Campaign name is required";
  }

  if (
    draft.launchMode === "SCHEDULED" &&
    show("scheduledAt") &&
    !draft.scheduledAt.trim()
  ) {
    errors.scheduledAt = "Scheduled time is required";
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
  if (!draft.name.trim()) return false;
  if (draft.recipientMode === "CSV" && draft.csvRowCount === 0) return false;
  return true;
}

export function newCampaignCanLaunch(draft: NewCampaignDraftInput): boolean {
  return newCampaignCanSaveDraft(draft);
}

export function newCampaignCanSchedule(draft: NewCampaignDraftInput): boolean {
  if (!newCampaignCanSaveDraft(draft)) return false;
  if (draft.launchMode !== "SCHEDULED") return false;
  return Boolean(draft.scheduledAt.trim());
}