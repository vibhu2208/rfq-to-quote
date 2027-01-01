import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_NAME_MAX_LENGTH,
  campaignNameFieldError,
  truncateCampaignNameInput,
} from "@/lib/campaigns/campaign-name";

describe("campaign name limits (KAN-230)", () => {
  it("caps input at 120 characters", () => {
    expect(CAMPAIGN_NAME_MAX_LENGTH).toBe(120);
    const long = "x".repeat(130);
    expect(truncateCampaignNameInput(long).length).toBe(120);
    expect(campaignNameFieldError(long)).toMatch(/at most 120/);
  });
});