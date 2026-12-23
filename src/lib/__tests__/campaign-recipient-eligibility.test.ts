import { describe, expect, it } from "vitest";
import {
  bulkRecipientPreviewLabel,
  leadsCampaignRecipientWhere,
  telemarketingCampaignRecipientWhere,
} from "@/lib/campaigns/recipient-eligibility";
import { buildCampaignRecipients } from "@/lib/campaigns/recipients";

describe("campaign recipient eligibility", () => {
  it("builds telemarketing where without selection", () => {
    expect(telemarketingCampaignRecipientWhere()).toEqual({
      archivedAt: null,
      phone: { not: "" },
    });
  });

  it("builds telemarketing where with selected ids", () => {
    expect(telemarketingCampaignRecipientWhere(["a", "b"])).toMatchObject({
      id: { in: ["a", "b"] },
    });
  });

  it("builds leads where for requirement intakes with phone", () => {
    expect(leadsCampaignRecipientWhere()).toEqual({
      archivedAt: null,
      intakeKind: "REQUIREMENT",
      customerPhone: { not: "" },
    });
  });

  it("dedupes phones when counting eligible telemarketing rows", () => {
    const count = buildCampaignRecipients({
      mode: "TELEMARKETING",
      messageTemplate: "Hi",
      telemarketingContacts: [
        {
          id: "c1",
          phone: "+91 90000 00001",
          name: "A",
          company: "",
          email: "",
        },
        {
          id: "c2",
          phone: "919000000001",
          name: "B",
          company: "",
          email: "",
        },
      ],
    }).pendingCount;
    expect(count).toBe(1);
  });
});

describe("bulkRecipientPreviewLabel", () => {
  it("shows loading copy", () => {
    expect(bulkRecipientPreviewLabel("TELEMARKETING", null, true)).toBe(
      "Loading count…"
    );
  });

  it("shows live count for telemarketing", () => {
    expect(bulkRecipientPreviewLabel("TELEMARKETING", 325, false)).toBe(
      "Will include 325 active telemarketing contacts with phone numbers"
    );
  });

  it("shows live count for leads", () => {
    expect(bulkRecipientPreviewLabel("LEADS", 12, false)).toBe(
      "Will include 12 active leads with phone numbers"
    );
  });
});