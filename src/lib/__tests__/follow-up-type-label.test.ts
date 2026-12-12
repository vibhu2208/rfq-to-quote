import { describe, expect, it } from "vitest";
import { formatFollowUpTypeLabel } from "@/lib/leads/follow-up-type-label";

describe("formatFollowUpTypeLabel", () => {
  it("maps known follow-up types", () => {
    expect(formatFollowUpTypeLabel("EMAIL")).toBe("Email");
    expect(formatFollowUpTypeLabel("CALL")).toBe("Call");
    expect(formatFollowUpTypeLabel("TASK")).toBe("Task");
    expect(formatFollowUpTypeLabel("WHATSAPP")).toBe("WhatsApp");
    expect(formatFollowUpTypeLabel("MEETING")).toBe("Meeting");
  });

  it("title-cases unknown types", () => {
    expect(formatFollowUpTypeLabel("SITE_VISIT")).toBe("Site Visit");
    expect(formatFollowUpTypeLabel("sms")).toBe("Sms");
  });

  it("handles empty input", () => {
    expect(formatFollowUpTypeLabel("")).toBe("—");
    expect(formatFollowUpTypeLabel("   ")).toBe("—");
  });
});