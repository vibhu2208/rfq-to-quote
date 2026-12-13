import { describe, expect, it } from "vitest";
import {
  publicRfqFormCanSubmit,
  publicRfqFormFieldErrors,
  publicRfqQuantityFieldError,
} from "@/lib/public-rfq-form-validation";

const validDraft = {
  company: "",
  contactName: "Ada Lovelace",
  productNeeded: "Network switches",
  email: "",
  phone: "",
  quantity: "",
  notes: "",
};

describe("publicRfqQuantityFieldError", () => {
  it("allows empty quantity", () => {
    expect(publicRfqQuantityFieldError("")).toBeNull();
  });

  it("rejects non-integer and sub-1 values but preserves typed strings", () => {
    expect(publicRfqQuantityFieldError("-3")).toBe(
      "Quantity must be a positive whole number"
    );
    expect(publicRfqQuantityFieldError("0")).toBe("Must be at least 1");
    expect(publicRfqQuantityFieldError("1.5")).toBe(
      "Quantity must be a positive whole number"
    );
    expect(publicRfqQuantityFieldError("12")).toBeNull();
  });
});

describe("publicRfqFormFieldErrors", () => {
  it("shows no errors before touch or submit", () => {
    expect(
      publicRfqFormFieldErrors(
        { ...validDraft, contactName: "", productNeeded: "" },
        { touched: {}, submitAttempted: false }
      )
    ).toEqual({});
  });

  it("shows required errors on blur", () => {
    expect(
      publicRfqFormFieldErrors(
        { ...validDraft, contactName: "" },
        { touched: { contactName: true }, submitAttempted: false }
      )
    ).toMatchObject({ contactName: "Contact name is required" });
  });

  it("validates email and phone when non-empty", () => {
    const errors = publicRfqFormFieldErrors(
      {
        ...validDraft,
        email: "not-an-email",
        phone: "abc",
        quantity: "-3",
      },
      { touched: { email: true, phone: true, quantity: true }, submitAttempted: false }
    );
    expect(errors.email).toBeTruthy();
    expect(errors.phone).toBeTruthy();
    expect(errors.quantity).toBeTruthy();
  });
});

describe("publicRfqFormCanSubmit", () => {
  it("blocks submit when required fields or validation fail", () => {
    expect(publicRfqFormCanSubmit(validDraft)).toBe(true);
    expect(publicRfqFormCanSubmit({ ...validDraft, contactName: "" })).toBe(
      false
    );
    expect(publicRfqFormCanSubmit({ ...validDraft, quantity: "0" })).toBe(false);
  });
});