import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_MESSAGE_MAX_LENGTH,
  CAMPAIGN_MERGE_VARIABLES,
  findUnknownCampaignMergeVariables,
  renderNewCampaignMessagePreview,
  validateCampaignMessage,
} from "@/lib/campaigns/campaign-message-validation";

describe("validateCampaignMessage", () => {
  it("accepts a message with supported merge variables", () => {
    const body = "Hi {{name}} at {{company}}, call {{phone}} or {{email}}.";
    const result = validateCampaignMessage(body);
    expect(result.canSave).toBe(true);
    expect(result.lengthError).toBeNull();
    expect(result.unknownVariableErrors).toEqual([]);
  });

  it("rejects empty message", () => {
    const result = validateCampaignMessage("   ");
    expect(result.canSave).toBe(false);
    expect(result.lengthError).toBe("Message is required");
  });

  it("rejects message over the WhatsApp length limit", () => {
    const body = "x".repeat(CAMPAIGN_MESSAGE_MAX_LENGTH + 1);
    const result = validateCampaignMessage(body);
    expect(result.canSave).toBe(false);
    expect(result.lengthError).toMatch(/4,?096/);
  });

  it("lists unknown merge variables", () => {
    const result = validateCampaignMessage(
      "Hi {{name}}, your {{order_id}} is ready."
    );
    expect(result.canSave).toBe(false);
    expect(result.unknownVariableErrors).toEqual([
      "Unknown variable: {{order_id}}",
    ]);
    expect(findUnknownCampaignMergeVariables("{{foo}} and {{bar}}")).toEqual([
      "bar",
      "foo",
    ]);
    expect(findUnknownCampaignMergeVariables("{{NAME}} {{Company}}")).toEqual(
      []
    );
  });

  it("exposes the supported merge variable list", () => {
    expect(CAMPAIGN_MERGE_VARIABLES).toEqual([
      "name",
      "company",
      "phone",
      "email",
    ]);
  });
});

describe("renderNewCampaignMessagePreview", () => {
  it("renders sample values for the new-campaign composer", () => {
    const { text, isSample } = renderNewCampaignMessagePreview(
      "Hi {{name}} from {{company}}"
    );
    expect(isSample).toBe(true);
    expect(text).toContain("Rahul Sharma");
    expect(text).toContain("Acme Corp");
  });
});