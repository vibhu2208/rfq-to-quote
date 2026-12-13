import { describe, expect, it } from "vitest";
import {
  campaignListStatusUrlNeedsNormalize,
  mergeCampaignListUrlParams,
  parseCampaignListStatusParam,
} from "@/lib/campaigns/list-url";

describe("campaign list status URL", () => {
  it("parses valid statuses and falls back to ALL", () => {
    expect(parseCampaignListStatusParam("DRAFT")).toBe("DRAFT");
    expect(parseCampaignListStatusParam("draft")).toBe("DRAFT");
    expect(parseCampaignListStatusParam("INVALID")).toBe("ALL");
  });

  it("flags invalid status query values for URL cleanup", () => {
    expect(campaignListStatusUrlNeedsNormalize("INVALID")).toBe(true);
    expect(campaignListStatusUrlNeedsNormalize("draft")).toBe(true);
    expect(campaignListStatusUrlNeedsNormalize("DRAFT")).toBe(false);
    expect(campaignListStatusUrlNeedsNormalize(null)).toBe(false);
  });

  it("merges q and status into existing params", () => {
    expect(
      mergeCampaignListUrlParams(new URLSearchParams("foo=bar"), {
        q: "launch",
        status: "DRAFT",
      }).toString()
    ).toBe("foo=bar&q=launch&status=DRAFT");
    expect(
      mergeCampaignListUrlParams(new URLSearchParams("status=DRAFT&q=old"), {
        q: "",
        status: "ALL",
      }).toString()
    ).toBe("");
  });
});