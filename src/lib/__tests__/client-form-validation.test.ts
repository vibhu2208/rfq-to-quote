import { describe, expect, it } from "vitest";
import {
  clientEmailFieldError,
  clientGstinFieldError,
  clientIfscFieldError,
  clientOnboardFieldErrors,
  clientOnboardFieldsValid,
  clientOnboardServerReject,
  clientOnboardTaxFieldErrors,
  clientOnboardTaxFieldsValid,
  clientOpeningBalanceFieldError,
  clientPanFieldError,
  clientPhoneFieldError,
  clientPincodeFieldError,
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

describe("clientPincodeFieldError", () => {
  it("ignores empty pin code", () => {
    expect(clientPincodeFieldError("")).toBeNull();
  });

  it("accepts 6-digit pin codes", () => {
    expect(clientPincodeFieldError("411001")).toBeNull();
  });

  it("rejects non-6-digit pin codes", () => {
    expect(clientPincodeFieldError("41100")).toMatch(/6 digits/i);
    expect(clientPincodeFieldError("4110012")).toMatch(/6 digits/i);
    expect(clientPincodeFieldError("41A001")).toMatch(/6 digits/i);
  });
});

describe("clientEmailFieldError", () => {
  it("ignores empty email", () => {
    expect(clientEmailFieldError("")).toBeNull();
  });

  it("rejects invalid email format", () => {
    expect(clientEmailFieldError("not-an-email")).toMatch(/valid email/i);
  });
});

describe("clientPhoneFieldError", () => {
  it("ignores empty phone", () => {
    expect(clientPhoneFieldError("")).toBeNull();
  });

  it("accepts slash-separated numbers", () => {
    expect(clientPhoneFieldError("9876543210/9123456789")).toBeNull();
  });

  it("rejects invalid phone tokens", () => {
    expect(clientPhoneFieldError("12ab")).toMatch(/digits/i);
  });
});

describe("clientOpeningBalanceFieldError", () => {
  it("allows empty or numeric balances", () => {
    expect(clientOpeningBalanceFieldError("")).toBeNull();
    expect(clientOpeningBalanceFieldError("1250.50")).toBeNull();
    expect(clientOpeningBalanceFieldError("-100")).toBeNull();
  });

  it("rejects non-numeric text", () => {
    expect(clientOpeningBalanceFieldError("abc")).toMatch(/numeric/i);
  });
});

describe("clientIfscFieldError", () => {
  it("ignores empty IFSC", () => {
    expect(clientIfscFieldError("")).toBeNull();
  });

  it("accepts standard IFSC codes case-insensitively", () => {
    expect(clientIfscFieldError("hdfc0001234")).toBeNull();
  });

  it("rejects invalid IFSC codes", () => {
    expect(clientIfscFieldError("XX")).toMatch(/11-character IFSC/i);
    expect(clientIfscFieldError("HDFC001234")).toMatch(/11-character IFSC/i);
  });
});

describe("clientOnboardFieldErrors", () => {
  it("maps opening balance and IFSC field errors", () => {
    const errors = clientOnboardFieldErrors({
      OpBal: "abc",
      ClientIFSCCode: "XX",
    });
    expect(errors.OpBal).toMatch(/numeric/i);
    expect(errors.ClientIFSCCode).toMatch(/IFSC/i);
  });

  it("maps pin, email, phone, and contact field errors", () => {
    const errors = clientOnboardFieldErrors(
      {
        GSTIN: "",
        ClientPAN: "",
        ClientPinCode: "123",
        ClientEmail: "bad@",
        ClientPhone1: "12",
      },
      [{ email: "x@", phone: "bad" }]
    );
    expect(errors.ClientPinCode).toMatch(/6 digits/i);
    expect(errors.ClientEmail).toBeTruthy();
    expect(errors.ClientPhone1).toBeTruthy();
    expect(errors["contact.0.email"]).toBeTruthy();
    expect(errors["contact.0.phone"]).toBeTruthy();
    expect(
      clientOnboardFieldsValid(
        {
          GSTIN: "09AAACL6442L1Z8",
          ClientPinCode: "411001",
          ClientEmail: "ops@acme.test",
          ClientPhone1: "9876543210",
        },
        [{ email: "buyer@acme.test", phone: "9000000001" }]
      )
    ).toBe(true);
  });
});

describe("clientOnboardServerReject", () => {
  it("returns API errors for invalid opening balance and IFSC", () => {
    const reject = clientOnboardServerReject({
      OpBal: "abc",
      ClientIFSCCode: "XX",
    });
    expect(reject).not.toBeNull();
    expect(reject?.error).toMatch(/numeric|IFSC/i);
    expect(reject?.fieldErrors.OpBal).toBeTruthy();
    expect(reject?.fieldErrors.ClientIFSCCode).toBeTruthy();
  });

  it("accepts valid onboard fields", () => {
    expect(
      clientOnboardServerReject({
        OpBal: "1250",
        ClientIFSCCode: "HDFC0001234",
        GSTIN: "09AAACL6442L1Z8",
      })
    ).toBeNull();
  });
});