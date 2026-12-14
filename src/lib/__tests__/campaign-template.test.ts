import { describe, expect, it } from "vitest";
import {
  renderCampaignMessage,
  renderCampaignPreview,
  pickCampaignPreviewVars,
} from "@/lib/campaigns/template";

describe("renderCampaignMessage", () => {
  it("interpolates known variables", () => {
    const out = renderCampaignMessage("Hi {{name}} at {{company}} ({{phone}})", {
      name: "Kim",
      company: "Initech",
      phone: "919333333333",
    });
    expect(out).toBe("Hi Kim at Initech (919333333333)");
  });

  it("leaves missing vars empty", () => {
    expect(renderCampaignMessage("Hello {{name}}", {})).toBe("Hello ");
  });
});

describe("renderCampaignPreview", () => {
  const template = "Hi {{name}}, thanks for connecting with {{company}}.";

  it("substitutes the first recipient when present", () => {
    const out = renderCampaignPreview(template, {
      name: "Kim",
      company: "Initech",
    });
    expect(out.text).toBe("Hi Kim, thanks for connecting with Initech.");
    expect(out.isSample).toBe(false);
  });

  it("uses sample values when no recipient fields are set", () => {
    const out = renderCampaignPreview(template, { name: "", company: "" });
    expect(out.text).toContain("Rahul Sharma");
    expect(out.text).toContain("Acme Corp");
    expect(out.isSample).toBe(true);
  });

  it("falls back to samples when recipient is omitted", () => {
    expect(pickCampaignPreviewVars(null).isSample).toBe(true);
    expect(renderCampaignPreview(template).isSample).toBe(true);
  });
});