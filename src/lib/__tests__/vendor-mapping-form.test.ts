import { describe, expect, it } from "vitest";
import {
  hasNewVendorMapRequiredFields,
  isNewVendorMapSubmittable,
  validateNewVendorMapForm,
} from "@/lib/vendor-mapping-form";

describe("validateNewVendorMapForm", () => {
  it("requires a non-empty trimmed vendor name", () => {
    expect(validateNewVendorMapForm({ name: "", email: "" })).toEqual({
      valid: false,
      messages: ["Vendor name is required."],
      fields: ["name"],
    });
    expect(validateNewVendorMapForm({ name: "   ", email: "" }).valid).toBe(
      false
    );
    expect(hasNewVendorMapRequiredFields({ name: "" })).toBe(false);
    expect(hasNewVendorMapRequiredFields({ name: "Acme" })).toBe(true);
  });

  it("allows blank optional email", () => {
    expect(validateNewVendorMapForm({ name: "Acme Corp", email: "" })).toEqual({
      valid: true,
    });
    expect(isNewVendorMapSubmittable({ name: "Acme Corp", email: "" })).toBe(
      true
    );
  });

  it("rejects malformed optional email", () => {
    const result = validateNewVendorMapForm({
      name: "Acme Corp",
      email: "not-an-email",
    });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.fields).toContain("email");
      expect(result.messages.join(" ")).toMatch(/valid email/i);
    }
  });
});