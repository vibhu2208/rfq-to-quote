import type { CampaignStatus } from "@prisma/client";

const EDITABLE_STATUSES: CampaignStatus[] = ["DRAFT", "SCHEDULED", "PAUSED"];

export function canDeleteCampaign(status: CampaignStatus): boolean {
  return status === "DRAFT";
}

/** Matches POST /api/campaigns/[id]/recipients eligibility (pre-launch edit). */
export function canEditCampaignRecipients(status: CampaignStatus): boolean {
  return EDITABLE_STATUSES.includes(status);
}

export function campaignRecipientsUpdateBodyValid(input: {
  recipientMode: "TELEMARKETING" | "LEADS" | "CSV";
  csvRowCount: number;
}): boolean {
  if (input.recipientMode === "CSV") return input.csvRowCount > 0;
  return true;
}