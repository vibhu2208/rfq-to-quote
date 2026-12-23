import { describe, expect, it } from "vitest";
import {
  mergeCampaignDetailAfterSave,
  normalizeCampaignDetailFromApi,
} from "@/lib/campaigns/campaign-detail";

/** KAN-301: patched message from API is reflected in merged drawer state. */
describe("campaign drawer save feedback (KAN-301)", () => {
  it("merges saved messageBody from PATCH payload", () => {
    const previous = normalizeCampaignDetailFromApi({
      id: "c1",
      name: "Draft",
      status: "DRAFT",
      launchMode: "INSTANT",
      messageBody: "Old text",
      recipientMode: "TELEMARKETING",
      recipients: [],
    });

    const fromApi = normalizeCampaignDetailFromApi({
      id: "c1",
      name: "Draft",
      status: "DRAFT",
      launchMode: "INSTANT",
      messageBody: "New text after save",
      recipientMode: "TELEMARKETING",
      recipients: [],
    });

    expect(mergeCampaignDetailAfterSave(previous, fromApi).messageBody).toBe(
      "New text after save"
    );
  });
});