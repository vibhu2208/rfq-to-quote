import { describe, expect, it } from "vitest";
import { telemarketingStatusUpdatedMessage } from "@/lib/telemarketing/constants";

describe("telemarketingStatusUpdatedMessage", () => {
  it("names the new call status", () => {
    expect(telemarketingStatusUpdatedMessage("CONNECTED")).toBe(
      "Status updated to Connected"
    );
    expect(telemarketingStatusUpdatedMessage("CALL_BACK_REQUESTED")).toBe(
      "Status updated to Call Back Requested"
    );
    expect(telemarketingStatusUpdatedMessage("COULDNT_CONNECT")).toBe(
      "Status updated to Couldn't Connect"
    );
  });
});
