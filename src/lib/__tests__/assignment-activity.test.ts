import { describe, expect, it } from "vitest";
import { formatLeadAssignmentActivityBody } from "@/lib/leads/assignment-activity";

describe("formatLeadAssignmentActivityBody", () => {
  it("names previous and new owners with optional reason", () => {
    expect(
      formatLeadAssignmentActivityBody({
        fromUser: { name: "Alice", email: "a@example.com" },
        toUser: { name: "Bob", email: "b@example.com" },
        reason: "Manual assignment",
      })
    ).toBe("from Alice to Bob — Manual assignment");
  });

  it("uses Unassigned when there is no prior owner", () => {
    expect(
      formatLeadAssignmentActivityBody({
        fromUser: null,
        toUser: { name: "Bob", email: null },
        reason: "",
      })
    ).toBe("from Unassigned to Bob");
  });
});