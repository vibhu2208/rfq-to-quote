import { describe, expect, it } from "vitest";
import {
  telemarketingNewContactRowFieldErrors,
  telemarketingNewContactsHaveInvalidFields,
} from "@/lib/telemarketing/new-contact-validation";

describe("telemarketingNewContactRowFieldErrors", () => {
  it("returns no errors when phone and email are empty", () => {
    expect(telemarketingNewContactRowFieldErrors({ phone: "", email: "" })).toEqual({});
  });

  it("flags invalid non-empty phone and email", () => {
    const errors = telemarketingNewContactRowFieldErrors({
      phone: "12ab",
      email: "not-an-email",
    });
    expect(errors.phone).toBeTruthy();
    expect(errors.email).toBe("Enter a valid email address");
  });

  it("accepts valid phone and email", () => {
    expect(
      telemarketingNewContactRowFieldErrors({
        phone: "9876543210",
        email: "a@b.co",
      })
    ).toEqual({});
  });
});

describe("telemarketingNewContactsHaveInvalidFields", () => {
  it("is true when any row has invalid phone or email", () => {
    expect(
      telemarketingNewContactsHaveInvalidFields([
        { phone: "", email: "" },
        { phone: "12ab", email: "" },
      ])
    ).toBe(true);
    expect(
      telemarketingNewContactsHaveInvalidFields([
        { phone: "9876543210", email: "bad" },
      ])
    ).toBe(true);
  });

  it("is false when all rows are empty or valid", () => {
    expect(
      telemarketingNewContactsHaveInvalidFields([
        { phone: "", email: "" },
        { phone: "9876543210", email: "ok@x.com" },
      ])
    ).toBe(false);
  });
});