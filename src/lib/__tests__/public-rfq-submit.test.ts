import { describe, expect, it } from "vitest";
import { publicRfqSubmitSchema } from "@/lib/public-rfq-submit";

describe("publicRfqSubmitSchema", () => {
  it("accepts phone-only submissions without email", () => {
    const parsed = publicRfqSubmitSchema.safeParse({
      contactName: "Buyer",
      productNeeded: "Switches",
      email: "",
      phone: "9876543210",
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts email-only submissions without phone", () => {
    const parsed = publicRfqSubmitSchema.safeParse({
      contactName: "Buyer",
      productNeeded: "Switches",
      email: "buyer@example.com",
      phone: "",
    });
    expect(parsed.success).toBe(true);
  });

  it("requires email or phone", () => {
    expect(
      publicRfqSubmitSchema.safeParse({
        contactName: "Buyer",
        productNeeded: "Switches",
        email: "",
        phone: "",
      }).success
    ).toBe(false);
  });

  it("rejects invalid email or phone when provided", () => {
    expect(
      publicRfqSubmitSchema.safeParse({
        contactName: "Buyer",
        productNeeded: "Switches",
        email: "not-an-email",
        phone: "",
      }).success
    ).toBe(false);
    expect(
      publicRfqSubmitSchema.safeParse({
        contactName: "Buyer",
        productNeeded: "Switches",
        email: "",
        phone: "abc",
      }).success
    ).toBe(false);
  });
});