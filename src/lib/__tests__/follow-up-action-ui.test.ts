import { describe, expect, it } from "vitest";
import {
  isLeadFollowUpActionBusy,
  isLeadFollowUpRowBusy,
  leadCreateQuoteButtonLabel,
  leadFollowUpActionButtonLabel,
  type LeadFollowUpBusyState,
} from "@/lib/leads/follow-up-action-ui";

describe("leadFollowUpActionButtonLabel", () => {
  const followId = "fu-1";

  it("shows idle labels when nothing is busy", () => {
    expect(leadFollowUpActionButtonLabel("complete", null, followId)).toBe(
      "Complete"
    );
    expect(leadFollowUpActionButtonLabel("reschedule", null, followId)).toBe(
      "Save time"
    );
    expect(leadFollowUpActionButtonLabel("cancel", null, followId)).toBe(
      "Cancel"
    );
  });

  it("shows busy label only for the matching action on the same follow-up", () => {
    const busy: LeadFollowUpBusyState = { id: followId, action: "reschedule" };
    expect(leadFollowUpActionButtonLabel("complete", busy, followId)).toBe(
      "Complete"
    );
    expect(leadFollowUpActionButtonLabel("reschedule", busy, followId)).toBe(
      "Saving…"
    );
    expect(leadFollowUpActionButtonLabel("cancel", busy, followId)).toBe(
      "Cancel"
    );
  });

  it("does not show busy labels for a different follow-up id", () => {
    const busy: LeadFollowUpBusyState = { id: "other", action: "complete" };
    expect(leadFollowUpActionButtonLabel("complete", busy, followId)).toBe(
      "Complete"
    );
  });
});

describe("isLeadFollowUpActionBusy", () => {
  it("is true only for the matching follow-up and action", () => {
    const busy: LeadFollowUpBusyState = { id: "fu-1", action: "reschedule" };
    expect(isLeadFollowUpActionBusy(busy, "fu-1", "reschedule")).toBe(true);
    expect(isLeadFollowUpActionBusy(busy, "fu-1", "complete")).toBe(false);
    expect(isLeadFollowUpActionBusy(busy, "fu-2", "reschedule")).toBe(false);
  });
});

describe("isLeadFollowUpRowBusy", () => {
  it("is true only when busy state targets that row", () => {
    expect(isLeadFollowUpRowBusy(null, "a")).toBe(false);
    expect(
      isLeadFollowUpRowBusy({ id: "a", action: "cancel" }, "a")
    ).toBe(true);
    expect(
      isLeadFollowUpRowBusy({ id: "a", action: "cancel" }, "b")
    ).toBe(false);
  });
});

describe("leadCreateQuoteButtonLabel", () => {
  it("shows Creating… only when creatingQuote is true", () => {
    expect(leadCreateQuoteButtonLabel(false, "page")).toBe("Create quotation");
    expect(leadCreateQuoteButtonLabel(false, "drawer")).toBe("Create quote");
    expect(leadCreateQuoteButtonLabel(true, "page")).toBe("Creating…");
    expect(leadCreateQuoteButtonLabel(true, "drawer")).toBe("Creating…");
  });
});