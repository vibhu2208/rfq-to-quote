import { describe, expect, it } from "vitest";
import {
  assignmentRuleCanSave,
  assignmentRuleFieldErrors,
} from "@/lib/leads/assignment-rule-validation";

describe("assignmentRuleFieldErrors", () => {
  const empty = { name: "", userIds: [] as string[] };

  it("shows nothing on untouched initial state", () => {
    expect(
      assignmentRuleFieldErrors(empty, { touched: {}, submitAttempted: false })
    ).toEqual({});
  });

  it("shows errors after submit attempt", () => {
    expect(
      assignmentRuleFieldErrors(empty, { touched: {}, submitAttempted: true })
    ).toEqual({
      name: "Rule name is required",
      assignees: "Select at least one assignee",
    });
  });

  it("shows name error after name field is touched", () => {
    expect(
      assignmentRuleFieldErrors(empty, {
        touched: { name: true },
        submitAttempted: false,
      })
    ).toEqual({ name: "Rule name is required" });
  });
});

describe("assignmentRuleCanSave", () => {
  it("requires name and assignees", () => {
    expect(assignmentRuleCanSave({ name: "", userIds: ["u1"] })).toBe(false);
    expect(assignmentRuleCanSave({ name: "RR India", userIds: [] })).toBe(false);
    expect(
      assignmentRuleCanSave({ name: "RR India", userIds: ["u1"] })
    ).toBe(true);
  });
});