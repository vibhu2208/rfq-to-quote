import { describe, expect, it } from "vitest";
import {
  mergeCampaignDetailAfterSave,
  normalizeCampaignDetailFromApi,
} from "@/lib/campaigns/campaign-detail";

describe("normalizeCampaignDetailFromApi", () => {
  it("coerces dates and recipient lists", () => {
    const detail = normalizeCampaignDetailFromApi({
      id: "c1",
      name: "QA bugfinder campaign",
      status: "DRAFT",
      launchMode: "INSTANT",
      scheduledAt: null,
      launchedAt: null,
      messageBody: "Hi {{name}}",
      recipientMode: "LEADS",
      totalRecipients: 1,
      queuedCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      pendingCount: 1,
      replyCount: 0,
      updatedAt: "2026-12-12T10:00:00.000Z",
      recipients: [
        {
          id: "r1",
          phone: "919876543210",
          name: "Rahul",
          company: "Acme",
          email: "",
          status: "PENDING",
          skipReason: "",
          messageBody: "",
          replyText: "",
        },
      ],
    });

    expect(detail.recipientMode).toBe("LEADS");
    expect(detail.updatedAt).toBe("2026-12-12T10:00:00.000Z");
    expect(detail.recipients).toHaveLength(1);
    expect(detail.recipients[0]?.name).toBe("Rahul");
  });
});

describe("mergeCampaignDetailAfterSave (KAN-287)", () => {
  const withRecipients = normalizeCampaignDetailFromApi({
    id: "c1",
    name: "Before",
    status: "DRAFT",
    launchMode: "INSTANT",
    messageBody: "Hi",
    recipientMode: "LEADS",
    totalRecipients: 1,
    pendingCount: 1,
    recipients: [
      {
        id: "r1",
        phone: "919876543210",
        name: "Rahul",
        status: "PENDING",
      },
    ],
  });

  it("keeps prior recipients when PATCH response omits them", () => {
    const patched = normalizeCampaignDetailFromApi({
      id: "c1",
      name: "After save",
      status: "DRAFT",
      launchMode: "INSTANT",
      messageBody: "Updated message",
      recipientMode: "LEADS",
      totalRecipients: 1,
      pendingCount: 1,
    });

    const merged = mergeCampaignDetailAfterSave(withRecipients, patched);
    expect(merged.messageBody).toBe("Updated message");
    expect(merged.recipients).toHaveLength(1);
    expect(merged.recipients[0]?.name).toBe("Rahul");
  });
});