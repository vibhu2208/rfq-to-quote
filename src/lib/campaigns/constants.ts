import type { CampaignStatus } from "@prisma/client";

export const CAMPAIGN_STATUSES: CampaignStatus[] = [
  "DRAFT",
  "SCHEDULED",
  "RUNNING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
  "PAUSED",
];

/** Outbound delivery channel for all campaigns in this app. */
export const CAMPAIGN_DELIVERY_CHANNEL_LABEL = "WhatsApp";

export const CAMPAIGN_STATUS_LABELS: Record<CampaignStatus, string> = {
  DRAFT: "Draft",
  SCHEDULED: "Scheduled",
  RUNNING: "Running",
  COMPLETED: "Completed",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
  PAUSED: "Paused",
};