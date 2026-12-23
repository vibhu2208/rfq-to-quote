import { describe, expect, it } from "vitest";
import {
  formatDatetimeLocalMin,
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

const fixedNow = new Date("2026-12-10T10:00:00");

describe("newCampaignFieldErrors", () => {
  it("shows no errors before touch or submit", () => {
    expect(
      newCampaignFieldErrors(
        { ...baseDraft, name: "" },
        { touched: {}, submitAttempted: false, now: fixedNow }
      )
    ).toEqual({});
  });

  it("requires name after blur or submit", () => {
    expect(
      newCampaignFieldErrors(
        { ...baseDraft, name: "" },
        { touched: { name: true }, submitAttempted: false, now: fixedNow }
      ).name
    ).toBeTruthy();
  });

  it("requires scheduled time in scheduled mode when touched", () => {
    const errors = newCampaignFieldErrors(
      { ...baseDraft, launchMode: "SCHEDULED", scheduledAt: "" },
      { touched: { scheduledAt: true }, submitAttempted: false, now: fixedNow }
    );
    expect(errors.scheduledAt).toBe("Scheduled time is required");
  });

  it("rejects past scheduled time immediately without blur", () => {
    const errors = newCampaignFieldErrors(
      {
        ...baseDraft,
        launchMode: "SCHEDULED",
        scheduledAt: "2020-01-01T10:00",
      },
      { touched: {}, submitAttempted: false, now: fixedNow }
    );
    expect(errors.scheduledAt).toBe("Scheduled time must be in the future");
  });

  it("rejects past scheduled time after blur", () => {
    const errors = newCampaignFieldErrors(
      {
        ...baseDraft,
        launchMode: "SCHEDULED",
        scheduledAt: "2020-01-01T10:00",
      },
      { touched: { scheduledAt: true }, submitAttempted: false, now: fixedNow }
    );
    expect(errors.scheduledAt).toBe("Scheduled time must be in the future");
  });

  it("rejects scheduled time equal to now", () => {
    const errors = newCampaignFieldErrors(
      {
        ...baseDraft,
        launchMode: "SCHEDULED",
        scheduledAt: "2026-12-10T10:00",
      },
      { touched: {}, submitAttempted: false, now: fixedNow }
    );
    expect(errors.scheduledAt).toBe("Scheduled time must be in the future");
  });

  it("rejects invalid scheduled datetime string", () => {
    const errors = newCampaignFieldErrors(
      {
        ...baseDraft,
        launchMode: "SCHEDULED",
        scheduledAt: "not-a-date",
      },
      { touched: {}, submitAttempted: false, now: fixedNow }
    );
    expect(errors.scheduledAt).toBe("Scheduled time must be in the future");
  });

  it("allows future scheduled time", () => {
    const errors = newCampaignFieldErrors(
      {
        ...baseDraft,
        launchMode: "SCHEDULED",
        scheduledAt: "2026-12-15T10:00",
      },
      { touched: { scheduledAt: true }, submitAttempted: false, now: fixedNow }
    );
    expect(errors.scheduledAt).toBeUndefined();
  });

  it("requires CSV upload when CSV mode is touched", () => {
    const errors = newCampaignFieldErrors(
      { ...baseDraft, recipientMode: "CSV", csvRowCount: 0 },
      { touched: { csvRecipients: true }, submitAttempted: false, now: fixedNow }
    );
    expect(errors.csvRecipients).toBeTruthy();
  });
});

describe("formatDatetimeLocalMin", () => {
  it("formats local datetime-local min string", () => {
    const d = new Date(2026, 11, 17, 9, 5);
    expect(formatDatetimeLocalMin(d)).toBe("2026-12-17T09:05");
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
      newCampaignCanSchedule(
        {
          ...baseDraft,
          launchMode: "SCHEDULED",
          scheduledAt: "",
        },
        fixedNow
      )
    ).toBe(false);
  });

  it("blocks schedule when scheduledAt is in the past", () => {
    expect(
      newCampaignCanSchedule(
        {
          ...baseDraft,
          launchMode: "SCHEDULED",
          scheduledAt: "2020-01-01T10:00",
        },
        fixedNow
      )
    ).toBe(false);
  });

  it("blocks schedule when scheduledAt equals now", () => {
    expect(
      newCampaignCanSchedule(
        {
          ...baseDraft,
          launchMode: "SCHEDULED",
          scheduledAt: "2026-12-10T10:00",
        },
        fixedNow
      )
    ).toBe(false);
  });

  it("allows schedule with future scheduledAt", () => {
    expect(
      newCampaignCanSchedule(
        {
          ...baseDraft,
          launchMode: "SCHEDULED",
          scheduledAt: "2026-12-15T10:00",
        },
        fixedNow
      )
    ).toBe(true);
  });

  it("allows launch when draft is valid for instant", () => {
    expect(newCampaignCanLaunch(baseDraft)).toBe(true);
  });

  it("ignores stale scheduledAt in validation draft when mode is Instant (KAN-285)", () => {
    const errors = newCampaignFieldErrors(
      {
        ...baseDraft,
        launchMode: "INSTANT",
        scheduledAt: "2020-01-01T10:00",
      },
      { touched: {}, submitAttempted: false, now: fixedNow }
    );
    expect(errors.scheduledAt).toBeUndefined();
    expect(newCampaignCanSaveDraft({ ...baseDraft, scheduledAt: "2020-01-01T10:00" })).toBe(
      true
    );
  });
});