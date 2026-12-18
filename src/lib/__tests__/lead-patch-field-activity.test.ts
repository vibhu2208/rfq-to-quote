import { describe, expect, it } from "vitest";
import { leadPatchActivityTitles } from "@/lib/leads/patch-field-activity";

describe("leadPatchActivityTitles", () => {
  it("logs phone, email, and requirement when each changes", () => {
    expect(
      leadPatchActivityTitles(
        {
          customerPhone: "9876543210",
          customerEmail: "old@example.com",
          rawText: "old need",
        },
        {
          customerPhone: "9123456780",
          customerEmail: "new@example.com",
          rawText: "new need",
        }
      )
    ).toEqual(["Phone updated", "Email updated", "Requirement updated"]);
  });

  it("skips unchanged fields", () => {
    expect(
      leadPatchActivityTitles(
        { customerPhone: "9876543210", customerEmail: "", rawText: "same" },
        { customerPhone: " 9876543210 ", customerEmail: "", rawText: "same" }
      )
    ).toEqual([]);
  });

  it("logs Contact updated when customerName changes", () => {
    expect(
      leadPatchActivityTitles(
        { customerName: "Ada" },
        { customerName: "Grace" }
      )
    ).toEqual(["Contact updated"]);
  });

  it("skips customerName when trimmed value matches before", () => {
    expect(
      leadPatchActivityTitles(
        { customerName: "Ada" },
        { customerName: "  Ada  " }
      )
    ).toEqual([]);
  });
});