import { describe, expect, it } from "vitest";
import { CAMPAIGN_INVALID_PHONE_SKIP_REASON } from "@/lib/campaigns/campaign-dialable-phone";
import {
  buildCampaignRecipients,
  dedupeRecipientsByPhone,
} from "@/lib/campaigns/recipients";

describe("campaign recipient builder", () => {
  it("dedupes by normalized phone", () => {
    const out = dedupeRecipientsByPhone([
      { phone: "+91 98765 43210" },
      { phone: "919876543210" },
      { phone: "9000000001" },
    ]);
    expect(out).toHaveLength(2);
  });

  it("builds telemarketing recipients with template vars", () => {
    const built = buildCampaignRecipients({
      mode: "TELEMARKETING",
      messageTemplate: "Hi {{name}} from {{company}}",
      telemarketingContacts: [
        {
          id: "c1",
          phone: "919876543210",
          name: "Sara",
          company: "Globex",
          email: "",
        },
      ],
    });
    expect(built.recipients).toHaveLength(1);
    expect(built.recipients[0].messageBody).toBe("Hi Sara from Globex");
    expect(built.recipients[0].contactId).toBe("c1");
    expect(built.pendingCount).toBe(1);
  });

  it("marks invalid telemarketing phones as skipped", () => {
    const built = buildCampaignRecipients({
      mode: "TELEMARKETING",
      messageTemplate: "Hi {{name}}",
      telemarketingContacts: [
        {
          id: "bad",
          phone: "1234567890123",
          name: "Bad",
          company: "",
          email: "",
        },
        {
          id: "good",
          phone: "9876500001",
          name: "Good",
          company: "",
          email: "",
        },
      ],
    });
    expect(built.pendingCount).toBe(1);
    expect(built.skippedCount).toBe(1);
    const skipped = built.recipients.find((row) => row.contactId === "bad");
    expect(skipped?.status).toBe("SKIPPED");
    expect(skipped?.skipReason).toBe(CAMPAIGN_INVALID_PHONE_SKIP_REASON);
  });

  it("builds CSV recipients", () => {
    const built = buildCampaignRecipients({
      mode: "CSV",
      messageTemplate: "Ping {{phone}}",
      csvRows: [{ phone: "919222222222" }],
    });
    expect(built.recipients[0].messageBody).toBe("Ping 9222222222");
  });
});