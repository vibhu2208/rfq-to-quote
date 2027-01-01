import { describe, expect, it } from "vitest";
import {
  formatGstVerificationClientError,
  GST_VERIFICATION_SERVICE_UNAVAILABLE,
  hasValidGstinChecksum,
  isValidGstinFormat,
} from "@/lib/accounting/gsp";

describe("GST verify client errors", () => {
  it("maps sandbox auth failures to a friendly message", () => {
    expect(
      formatGstVerificationClientError("Sandbox authenticate failed (401): expired")
    ).toBe(GST_VERIFICATION_SERVICE_UNAVAILABLE);
  });

  it("rejects invalid checksum GSTINs before portal lookup", () => {
    expect(isValidGstinFormat("09AALCT9919K1ZQ")).toBe(true);
    expect(hasValidGstinChecksum("09AALCT9919K1ZQ")).toBe(false);
  });
});