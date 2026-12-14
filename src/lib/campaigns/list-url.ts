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

export function buildCampaignListCommittedSearch(input: {
  q: string;
  status: string;
}): string {
  const params = new URLSearchParams();
  const trimmedQ = input.q.trim();
  if (trimmedQ) params.set("q", trimmedQ);
  if (input.status && input.status !== "ALL") params.set("status", input.status);
  return params.toString();
}

export function parseCampaignListUrlState(params: URLSearchParams): {
  q: string;
  status: string;
} {
  return {
    q: params.get("q") || "",
    status: parseCampaignListStatusParam(params.get("status")),
  };
}

/** Merge list filter state into existing query params (preserves unrelated keys). */
export function mergeCampaignListUrlParams(
  base: URLSearchParams,
  input: { q: string; status: string }
): URLSearchParams {
  const params = new URLSearchParams(base.toString());
  const trimmedQ = input.q.trim();
  if (trimmedQ) params.set("q", trimmedQ);
  else params.delete("q");
  patchCampaignListStatusParam(params, input.status);
  return params;
}