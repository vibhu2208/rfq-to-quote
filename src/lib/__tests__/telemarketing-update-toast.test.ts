import { describe, expect, it } from "vitest";
import { telemarketingPatchSuccessMessage } from "@/lib/telemarketing/constants";

describe("telemarketingPatchSuccessMessage", () => {
  it("names the field that was saved", () => {
    expect(telemarketingPatchSuccessMessage({ name: "Ravi" })).toBe("Name updated");
    expect(telemarketingPatchSuccessMessage({ phone: "9876543210" })).toBe("Phone updated");
    expect(telemarketingPatchSuccessMessage({ email: "a@b.c" })).toBe("Email updated");
    expect(telemarketingPatchSuccessMessage({ company: "Acme" })).toBe("Company updated");
    expect(telemarketingPatchSuccessMessage({ role: "IT" })).toBe("Role updated");
  });

  it("describes status, assignee, tags, and notes", () => {
    expect(telemarketingPatchSuccessMessage({ callStatus: "CONNECTED" })).toBe(
      "Status updated to Connected"
    );
    expect(telemarketingPatchSuccessMessage({ assignedToUserId: "u1" })).toBe(
      "Assignee updated"
    );
    expect(telemarketingPatchSuccessMessage({ tags: ["vip"] })).toBe("Tags updated");
    expect(telemarketingPatchSuccessMessage({ note: "Called" })).toBe("Note saved");
  });

  it("prefers the lead number when a lead was created", () => {
    expect(
      telemarketingPatchSuccessMessage({ moveToLead: true }, "L-12")
    ).toBe("Lead L-12 created");
    expect(telemarketingPatchSuccessMessage({ moveToLead: true })).toBe("Moved to lead");
  });
});
