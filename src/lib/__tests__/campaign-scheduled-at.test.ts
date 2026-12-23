import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_PAST_SCHEDULED_AT_ERROR,
  newCampaignPostScheduledAt,
  resolvePatchScheduledAt,
  resolveWriteScheduledAt,
} from "@/lib/campaigns/campaign-scheduled-at";

const fixedNow = new Date("2026-12-10T10:00:00");

describe("newCampaignPostScheduledAt (KAN-285)", () => {
  it("clears scheduledAt in Instant mode even when form still holds a value", () => {
    expect(newCampaignPostScheduledAt("INSTANT", "2020-01-01T10:00")).toBeNull();
    expect(newCampaignPostScheduledAt("INSTANT", "2030-01-01T10:00")).toBeNull();
  });

  it("serializes scheduledAt in Scheduled mode", () => {
    expect(newCampaignPostScheduledAt("SCHEDULED", "2030-01-01T10:00")).toBe(
      new Date("2030-01-01T10:00").toISOString()
    );
  });
});

describe("resolveWriteScheduledAt (KAN-285)", () => {
  it("rejects past scheduledAt for Instant drafts", () => {
    const result = resolveWriteScheduledAt({
      launchMode: "INSTANT",
      scheduledAt: "2020-01-01T10:00:00.000Z",
      now: fixedNow,
    });
    expect(result.error).toBe(CAMPAIGN_PAST_SCHEDULED_AT_ERROR);
  });

  it("drops future stale scheduledAt for Instant mode without error", () => {
    const result = resolveWriteScheduledAt({
      launchMode: "INSTANT",
      scheduledAt: "2030-01-01T10:00:00.000Z",
      now: fixedNow,
    });
    expect(result.error).toBeNull();
    expect(result.scheduledAt).toBeNull();
  });

  it("rejects past scheduledAt when saving as scheduled", () => {
    const result = resolveWriteScheduledAt({
      launchMode: "SCHEDULED",
      scheduledAt: "2020-01-01T10:00:00.000Z",
      saveAsScheduled: true,
      now: fixedNow,
    });
    expect(result.error).toBe(CAMPAIGN_PAST_SCHEDULED_AT_ERROR);
  });
});

describe("resolvePatchScheduledAt", () => {
  it("clears scheduledAt when switching launch mode to Instant", () => {
    const result = resolvePatchScheduledAt({
      existingLaunchMode: "SCHEDULED",
      patchLaunchMode: "INSTANT",
      now: fixedNow,
    });
    expect(result.error).toBeNull();
    expect(result.scheduledAt).toBeNull();
  });
});