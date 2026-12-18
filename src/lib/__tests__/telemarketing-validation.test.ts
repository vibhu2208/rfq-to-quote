import { describe, expect, it } from "vitest";
import {
  buildFieldUpdateBody,
  buildStatusChangeBody,
  normalizeTagsInput,
  parseTagsJson,
} from "@/lib/telemarketing/contact-update";
import {
  contactRequiresPhoneOrEmail,
  validateContactNameInput,
  validateEmailInput,
  validatePhoneInput,
} from "@/lib/telemarketing/validation";

describe("telemarketing validation", () => {
  it("allows empty phone on update", () => {
    expect(validatePhoneInput("")).toEqual({ ok: true, value: "" });
  });

  it("rejects invalid phone digits", () => {
    expect(validatePhoneInput("abc").ok).toBe(false);
    expect(validatePhoneInput("12ab").ok).toBe(false);
    expect(validatePhoneInput("123").ok).toBe(false);
    expect(validatePhoneInput("12345678901234567").ok).toBe(false);
  });

  it("accepts valid phone via lead phone rules", () => {
    expect(validatePhoneInput("+91 98765 43210")).toEqual({
      ok: true,
      value: "+91 98765 43210",
    });
    expect(validatePhoneInput("9876543210")).toEqual({
      ok: true,
      value: "9876543210",
    });
  });

  it("validates email format", () => {
    expect(validateEmailInput("notanemail").ok).toBe(false);
    expect(validateEmailInput("not-an-email").ok).toBe(false);
    expect(validateEmailInput("bad").ok).toBe(false);
    expect(validateEmailInput("a@b.co")).toEqual({ ok: true, value: "a@b.co" });
    expect(validateEmailInput("")).toEqual({ ok: true, value: "" });
  });

  it("creation requires phone or email", () => {
    expect(contactRequiresPhoneOrEmail("", "")).toBe(false);
    expect(contactRequiresPhoneOrEmail("9876543210", "")).toBe(true);
  });

  it("rejects empty contact names on update", () => {
    expect(validateContactNameInput("")).toEqual({
      ok: false,
      error: "Contact name cannot be empty",
    });
    expect(validateContactNameInput("   ")).toEqual({
      ok: false,
      error: "Contact name cannot be empty",
    });
    expect(validateContactNameInput("  Jane  ")).toEqual({
      ok: true,
      value: "Jane",
    });
  });
});

describe("telemarketing contact-update copy", () => {
  it("builds field update body", () => {
    expect(buildFieldUpdateBody("phone", "", "9876543210")).toBe(
      "Phone updated: — → 9876543210"
    );
  });

  it("builds status change body", () => {
    expect(buildStatusChangeBody("NO_ACTION", "CONNECTED")).toBe(
      "Status changed: No action → Connected"
    );
  });

  it("parses and normalizes tags", () => {
    expect(parseTagsJson(["District", "area"])).toEqual(["District", "area"]);
    expect(normalizeTagsInput(["District", "district", ""])).toEqual(["district"]);
  });
});