import { describe, expect, it } from "vitest";
import {
  telemarketingNewContactRowFieldErrors,
  telemarketingNewContactRowErrorsForIndex,
  telemarketingNewContactsHaveInvalidFields,
  telemarketingNewContactsSubmissionErrors,
} from "@/lib/telemarketing/new-contact-validation";

describe("telemarketingNewContactRowFieldErrors", () => {
  it("requires a non-empty trimmed name", () => {
    expect(telemarketingNewContactRowFieldErrors({ name: "", phone: "", email: "" })).toEqual({
      name: "Contact name cannot be empty",
      phone: "Phone or email is required",
    });
    expect(telemarketingNewContactRowFieldErrors({ name: "   ", phone: "9876543210", email: "" }))
      .toMatchObject({
      name: "Contact name cannot be empty",
    });
  });

  it("flags invalid non-empty phone and email", () => {
    const errors = telemarketingNewContactRowFieldErrors({
      name: "Jane",
      phone: "12ab",
      email: "not-an-email",
    });
    expect(errors.phone).toBeTruthy();
    expect(errors.email).toBe("Enter a valid email address");
  });

  it("accepts valid name, phone and email", () => {
    expect(
      telemarketingNewContactRowFieldErrors({
        name: "Jane",
        phone: "9876543210",
        email: "a@b.co",
      })
    ).toEqual({});
  });
});

describe("telemarketingNewContactsSubmissionErrors", () => {
  it("flags duplicate normalized phones across rows", () => {
    const errors = telemarketingNewContactsSubmissionErrors([
      { name: "A", phone: "9876543210", email: "" },
      { name: "B", phone: "+91 98765 43210", email: "" },
    ]);
    expect(errors[0]).toBe("Duplicate phone number (also in row 2)");
    expect(errors[1]).toBe("Duplicate phone number (also in row 1)");
  });
});

describe("telemarketingNewContactRowErrorsForIndex", () => {
  it("surfaces duplicate phone inline on both rows", () => {
    const contacts = [
      { name: "A", phone: "9876543210", email: "" },
      { name: "B", phone: "9876543210", email: "" },
    ];
    expect(telemarketingNewContactRowErrorsForIndex(contacts, 0).phone).toBe(
      "Duplicate phone number (also in row 2)"
    );
    expect(telemarketingNewContactRowErrorsForIndex(contacts, 1).phone).toBe(
      "Duplicate phone number (also in row 1)"
    );
  });
});

describe("telemarketingNewContactsHaveInvalidFields", () => {
  it("is true when any row has invalid fields", () => {
    expect(
      telemarketingNewContactsHaveInvalidFields([
        { name: "", phone: "", email: "" },
        { name: "Jane", phone: "12ab", email: "" },
      ])
    ).toBe(true);
    expect(
      telemarketingNewContactsHaveInvalidFields([
        { name: "Jane", phone: "9876543210", email: "bad" },
      ])
    ).toBe(true);
  });

  it("is false when all rows have valid name plus phone or email", () => {
    expect(
      telemarketingNewContactsHaveInvalidFields([
        { name: "Jane", phone: "9876543210", email: "" },
        { name: "Bob", phone: "", email: "ok@x.com" },
      ])
    ).toBe(false);
  });
});