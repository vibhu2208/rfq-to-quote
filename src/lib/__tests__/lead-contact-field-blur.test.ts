import { describe, expect, it } from "vitest";
import {
  leadContactBlurSaveIntent,
  leadContactFieldError,
  parseLeadPatchFieldErrors,
} from "@/lib/lead-contact-field-blur";

describe("leadContactBlurSaveIntent", () => {
  it("clears error when value unchanged from saved", () => {
    expect(
      leadContactBlurSaveIntent("customerEmail", "a@b.co", "a@b.co")
    ).toEqual({ action: "noop_clear_error" });
  });

  it("rejects invalid email before patch", () => {
    const intent = leadContactBlurSaveIntent(
      "customerEmail",
      "not-email",
      "a@b.co"
    );
    expect(intent.action).toBe("reject");
    if (intent.action === "reject") {
      expect(intent.error).toBeTruthy();
    }
  });

  it("patches trimmed valid phone", () => {
    expect(
      leadContactBlurSaveIntent("customerPhone", " 9876543210 ", "")
    ).toEqual({ action: "patch", value: "9876543210" });
  });

  it("rejects whitespace-only customerName", () => {
    const intent = leadContactBlurSaveIntent("customerName", "   ", "Ada Lovelace");
    expect(intent.action).toBe("reject");
    if (intent.action === "reject") {
      expect(intent.error).toBe("Contact name cannot be empty");
    }
  });

  it("patches trimmed customerName", () => {
    expect(
      leadContactBlurSaveIntent("customerName", "  Grace  ", "Ada")
    ).toEqual({ action: "patch", value: "Grace" });
  });
});

describe("leadContactFieldError", () => {
  it("allows empty contact fields", () => {
    expect(leadContactFieldError("customerEmail", "")).toBeNull();
    expect(leadContactFieldError("customerPhone", "")).toBeNull();
  });
});

describe("parseLeadPatchFieldErrors", () => {
  it("extracts nested fieldErrors from error object", () => {
    expect(
      parseLeadPatchFieldErrors({
        error: {
          fieldErrors: {
            customerEmail: ["Enter a valid email address"],
          },
        },
      })
    ).toEqual({ customerEmail: "Enter a valid email address" });
  });

  it("returns generic message when no contact field errors", () => {
    expect(parseLeadPatchFieldErrors({ error: "Forbidden" })).toEqual({
      generic: "Forbidden",
    });
  });
});