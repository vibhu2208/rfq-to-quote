import { describe, expect, it } from "vitest";
import { isCampaignRowActivationKey } from "@/lib/campaigns/campaign-row";

describe("isCampaignRowActivationKey", () => {
  it("accepts Enter and Space only", () => {
    expect(isCampaignRowActivationKey("Enter")).toBe(true);
    expect(isCampaignRowActivationKey(" ")).toBe(true);
    expect(isCampaignRowActivationKey("Tab")).toBe(false);
    expect(isCampaignRowActivationKey("Escape")).toBe(false);
  });
});