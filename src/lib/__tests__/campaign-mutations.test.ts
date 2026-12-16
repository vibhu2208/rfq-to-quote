import { describe, expect, it } from "vitest";
import {
  campaignRecipientsUpdateBodyValid,
  canDeleteCampaign,
  canEditCampaignRecipients,
} from "@/lib/campaigns/campaign-mutations";

describe("campaign mutations", () => {
  it("allows delete only for drafts", () => {
    expect(canDeleteCampaign("DRAFT")).toBe(true);
    expect(canDeleteCampaign("SCHEDULED")).toBe(false);
    expect(canDeleteCampaign("RUNNING")).toBe(false);
  });

  it("allows recipient edits for draft, scheduled, and paused", () => {
    expect(canEditCampaignRecipients("DRAFT")).toBe(true);
    expect(canEditCampaignRecipients("SCHEDULED")).toBe(true);
    expect(canEditCampaignRecipients("PAUSED")).toBe(true);
    expect(canEditCampaignRecipients("COMPLETED")).toBe(false);
  });

  it("requires CSV rows when updating CSV recipients", () => {
    expect(
      campaignRecipientsUpdateBodyValid({ recipientMode: "TELEMARKETING", csvRowCount: 0 })
    ).toBe(true);
    expect(
      campaignRecipientsUpdateBodyValid({ recipientMode: "CSV", csvRowCount: 0 })
    ).toBe(false);
    expect(
      campaignRecipientsUpdateBodyValid({ recipientMode: "CSV", csvRowCount: 3 })
    ).toBe(true);
  });
});