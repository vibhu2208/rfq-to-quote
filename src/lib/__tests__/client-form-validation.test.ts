import { describe, expect, it } from "vitest";
import {
  clientGstinFieldError,
  clientOnboardTaxFieldErrors,
  clientOnboardTaxFieldsValid,
  clientPanFieldError,
} from "@/lib/client-form-validation";

describe("clientGstinFieldError", () => {
  it("ignores empty GSTIN", () => {
    expect(clientGstinFieldError("")).toBeNull();
    expect(clientGstinFieldError("  ")).toBeNull();
  });

  it("accepts a valid GSTIN (trimmed & uppercased)", () => {
    expect(clientGstinFieldError(" 27aabCU9603r1zx ")).toBeNull();
  });

  it("rejects invalid GSTIN format", () => {
    expect(clientGstinFieldError("27AABCU9603R1Z")).toMatch(/15-character GSTIN/i);
    expect(clientGstinFieldError("not-a-gstin")).toMatch(/15-character GSTIN/i);
  });
});

describe("clientPanFieldError", () => {
  it("ignores empty PAN", () => {
    expect(clientPanFieldError("")).toBeNull();
  });

  it("accepts a valid PAN", () => {
    expect(clientPanFieldError(" aabcu9603r ")).toBeNull();
  });

  it("rejects invalid PAN format", () => {
    expect(clientPanFieldError("ABC123")).toMatch(/10-character PAN/i);
    expect(clientPanFieldError("1234567890")).toMatch(/10-character PAN/i);
  });
});

describe("clientOnboardTaxFieldErrors", () => {
  it("maps GSTIN and ClientPAN field errors", () => {
    expect(
      clientOnboardTaxFieldErrors({ GSTIN: "bad", ClientPAN: "AABCU9603R" })
    ).toEqual({ GSTIN: expect.stringMatching(/GSTIN/) });
    expect(
      clientOnboardTaxFieldErrors({
        GSTIN: "27AABCU9603R1ZX",
        ClientPAN: "xx",
      })
    ).toEqual({ ClientPAN: expect.stringMatching(/PAN/) });
  });

  it("reports valid when both are empty or valid", () => {
    expect(clientOnboardTaxFieldsValid({ GSTIN: "", ClientPAN: "" })).toBe(true);
    expect(
      clientOnboardTaxFieldsValid({
        GSTIN: "27AABCU9603R1ZX",
        ClientPAN: "AABCU9603R",
      })
    ).toBe(true);
    expect(clientOnboardTaxFieldsValid({ GSTIN: "invalid" })).toBe(false);
  });
});