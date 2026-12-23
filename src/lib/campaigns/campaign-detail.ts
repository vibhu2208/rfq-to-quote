import type { CampaignStatus } from "@prisma/client";

export type CampaignRecipientDetail = {
  id: string;
  phone: string;
  name: string;
  company: string;
  email: string;
  status: string;
  skipReason: string;
  messageBody: string;
  replyText: string;
};

export type CampaignDetailRecord = {
  id: string;
  name: string;
  status: CampaignStatus;
  launchMode: string;
  scheduledAt: string | null;
  launchedAt: string | null;
  messageBody: string;
  recipientMode: string;
  totalRecipients: number;
  queuedCount: number;
  deliveredCount: number;
  failedCount: number;
  pendingCount: number;
  replyCount: number;
  updatedAt: string;
  recipients: CampaignRecipientDetail[];
};

function asIso(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  return null;
}

function normalizeRecipient(raw: Record<string, unknown>): CampaignRecipientDetail {
  return {
    id: String(raw.id ?? ""),
    phone: String(raw.phone ?? ""),
    name: String(raw.name ?? ""),
    company: String(raw.company ?? ""),
    email: String(raw.email ?? ""),
    status: String(raw.status ?? ""),
    skipReason: String(raw.skipReason ?? ""),
    messageBody: String(raw.messageBody ?? ""),
    replyText: String(raw.replyText ?? ""),
  };
}

/** Maps GET /api/campaigns/[id] JSON into a stable client shape (dates as ISO strings). */
/** Preserve recipients when PATCH omits them (detail payload is campaign-only). */
export function mergeCampaignDetailAfterSave(
  previous: CampaignDetailRecord | null,
  fromApi: CampaignDetailRecord
): CampaignDetailRecord {
  if (!previous || previous.id !== fromApi.id) return fromApi;
  if (fromApi.recipients.length > 0) return fromApi;
  return { ...fromApi, recipients: previous.recipients };
}

export function normalizeCampaignDetailFromApi(
  raw: Record<string, unknown>
): CampaignDetailRecord {
  const recipientsRaw = Array.isArray(raw.recipients) ? raw.recipients : [];
  return {
    id: String(raw.id ?? ""),
    name: String(raw.name ?? ""),
    status: raw.status as CampaignStatus,
    launchMode: String(raw.launchMode ?? ""),
    scheduledAt: asIso(raw.scheduledAt),
    launchedAt: asIso(raw.launchedAt),
    messageBody: String(raw.messageBody ?? ""),
    recipientMode: String(raw.recipientMode ?? ""),
    totalRecipients: Number(raw.totalRecipients ?? 0),
    queuedCount: Number(raw.queuedCount ?? 0),
    deliveredCount: Number(raw.deliveredCount ?? 0),
    failedCount: Number(raw.failedCount ?? 0),
    pendingCount: Number(raw.pendingCount ?? 0),
    replyCount: Number(raw.replyCount ?? 0),
    updatedAt: asIso(raw.updatedAt) ?? new Date(0).toISOString(),
    recipients: recipientsRaw.map((r) =>
      normalizeRecipient(r as Record<string, unknown>)
    ),
  };
}