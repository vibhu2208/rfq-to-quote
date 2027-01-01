export const CAMPAIGN_NAME_MAX_LENGTH = 120;

export function truncateCampaignNameInput(value: string): string {
  return value.slice(0, CAMPAIGN_NAME_MAX_LENGTH);
}

export function campaignNameFieldError(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return "Campaign name is required";
  if (trimmed.length > CAMPAIGN_NAME_MAX_LENGTH) {
    return `Campaign name must be at most ${CAMPAIGN_NAME_MAX_LENGTH} characters`;
  }
  return undefined;
}