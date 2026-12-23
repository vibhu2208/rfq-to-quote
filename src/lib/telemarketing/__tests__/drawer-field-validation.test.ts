import { describe, expect, it } from "vitest";
import { telemarketingDrawerNameFieldValidation } from "@/lib/telemarketing/drawer-field-validation";

describe("telemarketingDrawerNameFieldValidation", () => {
  it("accepts trimmed non-empty names", () => {
    expect(telemarketingDrawerNameFieldValidation("  Acme  ")).toEqual({
      ok: true,
      value: "Acme",
    });
  });

  it("rejects empty or whitespace-only names", () => {
    expect(telemarketingDrawerNameFieldValidation("   ")).toEqual({
      ok: false,
      error: "Contact name cannot be empty",
    });
    expect(telemarketingDrawerNameFieldValidation("")).toEqual({
      ok: false,
      error: "Contact name cannot be empty",
    });
  });
});