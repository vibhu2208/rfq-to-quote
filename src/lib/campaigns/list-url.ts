import { CAMPAIGN_STATUSES } from "@/lib/campaigns/constants";
import type { CampaignStatus } from "@prisma/client";

export function campaignsListUrlPath(params: URLSearchParams): string {
  const qs = params.toString();
  return qs ? `/campaigns?${qs}` : "/campaigns";
}

export function parseCampaignListStatusParam(
  raw: string | null | undefined
): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "ALL";
  const key = trimmed.toUpperCase();
  if (key === "ALL") return "ALL";
  if ((CAMPAIGN_STATUSES as readonly string[]).includes(key)) {
    return key as CampaignStatus;
  }
  return "ALL";
}

export function campaignListStatusUrlNeedsNormalize(
  raw: string | null | undefined
): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return false;
  const parsed = parseCampaignListStatusParam(raw);
  if (parsed === "ALL") return true;
  return trimmed !== parsed;
}

export function patchCampaignListStatusParam(
  params: URLSearchParams,
  status: string
): void {
  if (!status || status === "ALL") params.delete("status");
  else params.set("status", status);
}