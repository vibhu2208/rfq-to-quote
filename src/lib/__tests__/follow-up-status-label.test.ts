import { describe, expect, it } from "vitest";
import { formatFollowUpStatusLabel } from "@/lib/leads/follow-up-status-label";

describe("formatFollowUpStatusLabel", () => {
  it("maps known follow-up statuses to sentence-case labels", () => {
    expect(formatFollowUpStatusLabel("OVERDUE")).toBe("Overdue");
    expect(formatFollowUpStatusLabel("PENDING")).toBe("Pending");
    expect(formatFollowUpStatusLabel("DONE")).toBe("Completed");
    expect(formatFollowUpStatusLabel("CANCELLED")).toBe("Cancelled");
  });

  it("handles mixed case and falls back for unknown values", () => {
    expect(formatFollowUpStatusLabel("pending")).toBe("Pending");
    expect(formatFollowUpStatusLabel("CUSTOM_STATE")).toBe("Custom State");
    expect(formatFollowUpStatusLabel("")).toBe("—");
  });
});