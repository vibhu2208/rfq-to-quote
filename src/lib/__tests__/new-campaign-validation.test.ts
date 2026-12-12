import { describe, expect, it } from "vitest";
import {
  newCampaignCanLaunch,
  newCampaignCanSaveDraft,
  newCampaignCanSchedule,
  newCampaignFieldErrors,
} from "@/lib/campaigns/new-campaign-validation";

const baseDraft = {
  name: "June outreach",
  launchMode: "INSTANT" as const,
  scheduledAt: "",
  recipientMode: "LEADS" as const,
  csvRowCount: 0,
};

describe("newCampaignFieldErrors", () => {
  it("shows no errors before touch or submit", () => {
    expect(
      newCampaignFieldErrors(
        { ...baseDraft, name: "" },
        { touched: {}, submitAttempted: false }
      )
    ).toEqual({});
  });

  it("requires name after blur or submit", () => {
    expect(
      newCampaignFieldErrors(
        { ...baseDraft, name: "" },
        { touched: { name: true }, submitAttempted: false }
      ).name
    ).toBeTruthy();
  });

  it("requires scheduled time in scheduled mode when touched", () => {
    const errors = newCampaignFieldErrors(
      { ...baseDraft, launchMode: "SCHEDULED", scheduledAt: "" },
      { touched: { scheduledAt: true }, submitAttempted: false }
    );
    expect(errors.scheduledAt).toBeTruthy();
  });

  it("requires CSV upload when CSV mode is touched", () => {
    const errors = newCampaignFieldErrors(
      { ...baseDraft, recipientMode: "CSV", csvRowCount: 0 },
      { touched: { csvRecipients: true }, submitAttempted: false }
    );
    expect(errors.csvRecipients).toBeTruthy();
  });
});

describe("newCampaign action guards", () => {
  it("blocks save when name empty or CSV missing", () => {
    expect(newCampaignCanSaveDraft({ ...baseDraft, name: "" })).toBe(false);
    expect(
      newCampaignCanSaveDraft({
        ...baseDraft,
        recipientMode: "CSV",
        csvRowCount: 0,
      })
    ).toBe(false);
    expect(newCampaignCanSaveDraft(baseDraft)).toBe(true);
  });

  it("blocks schedule without scheduledAt", () => {
    expect(
      newCampaignCanSchedule({
        ...baseDraft,
        launchMode: "SCHEDULED",
        scheduledAt: "",
      })
    ).toBe(false);
    expect(
      newCampaignCanSchedule({
        ...baseDraft,
        launchMode: "SCHEDULED",
        scheduledAt: "2026-12-15T10:00",
      })
    ).toBe(true);
  });

  it("allows launch when draft is valid for instant", () => {
    expect(newCampaignCanLaunch(baseDraft)).toBe(true);
  });
});